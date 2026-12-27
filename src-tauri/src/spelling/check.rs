use std::{
    ops::Range,
    ptr::{null_mut, NonNull},
    sync::Mutex,
};

use block2::RcBlock;
use objc2::{rc::Retained, runtime::AnyObject};
use objc2_app_kit::NSSpellChecker;
use objc2_foundation::{
    NSArray, NSDictionary, NSGrammarCorrections, NSGrammarRange, NSGrammarUserDescription,
    NSOrthography, NSRange, NSString, NSTextCheckingResult, NSTextCheckingType, NSValue,
};
use serde::Serialize;
use tokio::sync::oneshot;

use super::NO_DOCUMENT;

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Spelling,
    Grammar,
}

/// A marked passage. Positions count UTF-16 units, like JavaScript strings.
#[derive(Debug, PartialEq, Serialize)]
pub struct Issue {
    pub kind: Kind,
    pub from: usize,
    pub to: usize,
    /// What is wrong, in the system's words; only grammar has it.
    pub message: Option<String>,
    /// Replacements known without asking for guesses; only grammar has them.
    pub corrections: Vec<String>,
}

impl Issue {
    fn spelling(range: NSRange) -> Self {
        let Range { start, end } = range.into();
        Self {
            kind: Kind::Spelling,
            from: start,
            to: end,
            message: None,
            corrections: Vec::new(),
        }
    }

    /** Reads one grammar detail, whose range counts from the start of its sentence. */
    fn grammar(sentence: NSRange, detail: &NSDictionary<NSString, AnyObject>) -> Option<Self> {
        // SAFETY: the system defines the keys and stores a range value under the first one.
        let (range, message, corrections) = unsafe {
            (
                detail
                    .objectForKey(NSGrammarRange)?
                    .downcast_ref::<NSValue>()?
                    .rangeValue(),
                detail.objectForKey(NSGrammarUserDescription),
                detail.objectForKey(NSGrammarCorrections),
            )
        };
        let from = sentence.location + range.location;
        Some(Self {
            kind: Kind::Grammar,
            from,
            to: from + range.length,
            message: message.as_deref().and_then(string),
            corrections: corrections
                .as_deref()
                .and_then(|list| list.downcast_ref::<NSArray>())
                .map(|list| list.iter().filter_map(|item| string(&item)).collect())
                .unwrap_or_default(),
        })
    }
}

/**
 * Asks the system to check `text` in the background, in the language it
 * detects. The answer arrives on a thread that the system picks.
 */
pub fn request(text: &str) -> oneshot::Receiver<Vec<Issue>> {
    let (sender, receiver) = oneshot::channel();
    let sender = Mutex::new(Some(sender));
    let answer = RcBlock::new(
        move |_, results: NonNull<NSArray<NSTextCheckingResult>>, _: NonNull<NSOrthography>, _| {
            if let Some(sender) = sender.lock().unwrap().take() {
                // SAFETY: the system passes a valid array for the duration of the call.
                let _ = sender.send(issues(unsafe { results.as_ref() }));
            }
        },
    );
    let types = NSTextCheckingType::Orthography
        | NSTextCheckingType::Spelling
        | NSTextCheckingType::Grammar;
    let text = NSString::from_str(text);
    // SAFETY: the range covers exactly the text, and the block may run on any thread.
    unsafe {
        NSSpellChecker::sharedSpellChecker()
            .requestCheckingOfString_range_types_options_inSpellDocumentWithTag_completionHandler(
                &text,
                NSRange::new(0, text.length()),
                types.0,
                None,
                NO_DOCUMENT,
                Some(&answer),
            );
    }
    receiver
}

/**
 * Detects the language of `word` from the text around it. Without one, the
 * system would suggest words of its first language only.
 */
pub fn language(text: &NSString, word: NSRange) -> Option<Retained<NSString>> {
    let checker = NSSpellChecker::sharedSpellChecker();
    let mut orthography = None;
    // SAFETY: the range covers exactly the text, and the word count may be null.
    unsafe {
        checker.checkString_range_types_options_inSpellDocumentWithTag_orthography_wordCount(
            text,
            NSRange::new(0, text.length()),
            NSTextCheckingType::Orthography.0,
            None,
            NO_DOCUMENT,
            Some(&mut orthography),
            null_mut(),
        );
    }
    checker.languageForWordRange_inString_orthography(word, text, orthography.as_deref())
}

fn issues(results: &NSArray<NSTextCheckingResult>) -> Vec<Issue> {
    results
        .iter()
        .flat_map(|result| match result.resultType() {
            NSTextCheckingType::Spelling => vec![Issue::spelling(result.range())],
            NSTextCheckingType::Grammar => grammar_issues(&result),
            _ => Vec::new(),
        })
        .collect()
}

fn grammar_issues(result: &NSTextCheckingResult) -> Vec<Issue> {
    let Some(details) = result.grammarDetails() else {
        return Vec::new();
    };
    details
        .iter()
        .filter_map(|detail| Issue::grammar(result.range(), &detail))
        .collect()
}

fn string(object: &AnyObject) -> Option<String> {
    object.downcast_ref::<NSString>().map(ToString::to_string)
}
