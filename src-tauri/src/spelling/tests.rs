use std::time::Instant;

use objc2::{rc::Retained, runtime::AnyObject};
use objc2_foundation::{NSGrammarRange, NSGrammarUserDescription, NSTextCheckingResult, NSValue};

use super::*;
use check::Kind;

fn check(text: &str) -> Vec<Issue> {
    check::request(text)
        .blocking_recv()
        .expect("the system answers")
}

/** The marked passages, cut out by the positions that JavaScript would use. */
fn marked(text: &str) -> Vec<String> {
    let units: Vec<u16> = text.encode_utf16().collect();
    check(text)
        .iter()
        .map(|issue| String::from_utf16(&units[issue.from..issue.to]).unwrap())
        .collect()
}

/** Whether the system brings a dictionary; build machines may lack the German one. */
fn speaks(language: &str) -> bool {
    let known = strings(&NSSpellChecker::sharedSpellChecker().availableLanguages());
    let speaks = known.iter().any(|known| known.starts_with(language));
    if !speaks {
        eprintln!("skipped: no dictionary for {language}");
    }
    speaks
}

#[test]
fn counts_positions_like_javascript() {
    if speaks("en") {
        assert_eq!(
            marked("The café 😀 has a very nice gardenn 👩‍👩‍👧 and a tabel."),
            ["gardenn", "tabel"]
        );
    }
}

#[test]
fn detects_the_language_of_each_text() {
    if speaks("en") && speaks("de") {
        assert_eq!(marked("Übrigens schläft der Bär im grünen Wlad."), ["Wlad"]);
        assert_eq!(marked("The bear sleeps in the green gardenn."), ["gardenn"]);
    }
}

#[test]
fn leaves_addresses_alone() {
    if speaks("en") {
        let text =
            "Please visit https://exampel.org/foobaar-blubbb or write to frankk@foobaar.org.";
        assert_eq!(marked(text), [""; 0]);
    }
}

#[test]
fn explains_grammar_at_the_word_itself() {
    if !speaks("en") {
        return;
    }
    let issues = check("All is well. This are a test.");
    // The grammar model is a separate download, so its absence proves nothing.
    let Some(issue) = issues.first() else { return };
    assert_eq!(
        (&issue.kind, issue.from, issue.to),
        (&Kind::Grammar, 18, 21)
    );
    assert_eq!(issue.corrections, ["is"]);
    assert!(issue.message.is_some());
}

#[test]
fn suggests_replacements() {
    if speaks("en") {
        let text = "😀 This is a mistke.";
        assert!(spelling_guesses(text, 13, 19).contains(&"mistake".to_owned()));
    }
    if speaks("de") {
        let text = "Das ist ein Fehlr im Text.";
        assert!(spelling_guesses(text, 12, 17).contains(&"Fehler".to_owned()));
    }
    assert!(spelling_guesses("kurz", 2, 9).is_empty());
}

/** Prints how long a book of about 100,000 words takes; run it with `--ignored --nocapture`. */
#[test]
#[ignore = "measures only"]
fn measures_a_long_document() {
    let paragraphs: Vec<String> = (0..2000)
        .map(|k| {
            let sentence = "Der Morgen war ruhig, und Anna ging langsahm die Straße hinunter. ";
            format!("Absatz {k}. {}", sentence.repeat(5))
        })
        .collect();
    let words: usize = paragraphs
        .iter()
        .map(|text| text.split_whitespace().count())
        .sum();
    for (name, texts) in [
        ("one screen", &paragraphs[..40]),
        ("whole book", &paragraphs[..]),
    ] {
        let start = Instant::now();
        let requests: Vec<_> = texts.iter().map(|text| check::request(text)).collect();
        let started = start.elapsed();
        let found: usize = requests
            .into_iter()
            .map(|request| request.blocking_recv().unwrap().len())
            .sum();
        println!(
            "{name}: {found} issues, caller blocked {started:?}, done after {:?}",
            start.elapsed()
        );
    }
    println!("{words} words");
}

/** A grammar finding of the system for `sentence`, with or without its own range. */
fn grammar_result(sentence: NSRange, range: Option<NSRange>) -> Retained<NSTextCheckingResult> {
    let message = NSString::from_str("Unvollständig.");
    // SAFETY: a range is a plain value.
    let range = range.map(|range| unsafe { NSValue::valueWithRange(range) });
    // SAFETY: both constants are defined by the system and never change.
    let (range_key, message_key) = unsafe { (NSGrammarRange, NSGrammarUserDescription) };
    let detail: Retained<NSDictionary<NSString, AnyObject>> = match &range {
        Some(range) => NSDictionary::from_slices(
            &[message_key, range_key],
            &[message.as_ref(), range.as_ref()],
        ),
        None => NSDictionary::from_slices(&[message_key], &[message.as_ref()]),
    };
    // SAFETY: the details hold the values that the system documents for their keys.
    unsafe {
        NSTextCheckingResult::grammarCheckingResultWithRange_details(
            sentence,
            &NSArray::from_retained_slice(&[detail]),
        )
    }
}

fn places(results: &[Retained<NSTextCheckingResult>], text_length: usize) -> Vec<(usize, usize)> {
    check::issues(&NSArray::from_retained_slice(results), text_length)
        .iter()
        .map(|issue| (issue.from, issue.to))
        .collect()
}

#[test]
fn blames_the_whole_sentence_without_a_grammar_range() {
    let result = grammar_result(NSRange::new(4, 10), None);
    assert_eq!(places(&[result], 20), [(4, 14)]);
}

#[test]
fn drops_empty_and_impossible_ranges() {
    let word = |from, length| {
        NSTextCheckingResult::spellCheckingResultWithRange(NSRange::new(from, length))
    };
    let not_found = isize::MAX as usize;
    let results = [
        word(3, 0),
        word(18, 5),
        word(not_found, 1),
        grammar_result(NSRange::new(4, 10), Some(NSRange::new(0, 0))),
        grammar_result(NSRange::new(4, 10), Some(NSRange::new(not_found, 2))),
        word(15, 5),
    ];
    assert_eq!(places(&results, 20), [(15, 20)]);
}
