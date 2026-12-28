mod check;

use objc2_app_kit::NSSpellChecker;
use objc2_foundation::{
    ns_string, NSArray, NSDictionary, NSNumber, NSRange, NSString, NSUserDefaults,
};
use tauri::AppHandle;
use tokio::sync::oneshot;

use check::Issue;

/// Checks that belong to no particular document of the system's checker.
const NO_DOCUMENT: isize = 0;

/**
 * Lets the web view check spelling, which corrections while typing depend on,
 * but not grammar: it would lift every new finding out of the text for a
 * second, where it stays behind when the text scrolls, and our own check marks
 * grammar anyway. WebKit reads both switches when its first view appears; as
 * registered defaults they give way to whatever the user picks later in the
 * context menu.
 */
pub fn enable_by_default() {
    let on = NSNumber::new_bool(true);
    let off = NSNumber::new_bool(false);
    let switches = NSDictionary::from_slices(
        &[
            ns_string!("WebContinuousSpellCheckingEnabled"),
            ns_string!("WebGrammarCheckingEnabled"),
        ],
        &[on.as_ref(), off.as_ref()],
    );
    // SAFETY: both values are numbers, which are valid property list objects.
    unsafe { NSUserDefaults::standardUserDefaults().registerDefaults(&switches) };
}

/**
 * Finds the spelling and grammar issues of each text. AppKit does not promise
 * that its checker is thread-safe, so the requests start on the main thread;
 * the system then works in the background.
 */
#[tauri::command]
pub async fn check_spelling(app: AppHandle, texts: Vec<String>) -> Result<Vec<Vec<Issue>>, String> {
    let (sender, requests) = oneshot::channel();
    app.run_on_main_thread(move || {
        let _ = sender.send(
            texts
                .iter()
                .map(|text| check::request(text))
                .collect::<Vec<_>>(),
        );
    })
    .map_err(|error| error.to_string())?;

    let mut answers = Vec::new();
    for request in requests.await.map_err(|error| error.to_string())? {
        answers.push(request.await.map_err(|error| error.to_string())?);
    }
    Ok(answers)
}

/**
 * Suggests replacements for the word at `from..to`, counted in UTF-16 units.
 * `text` is its whole paragraph, which tells the system the language.
 */
#[tauri::command]
pub fn spelling_guesses(text: &str, from: usize, to: usize) -> Vec<String> {
    let text = NSString::from_str(text);
    if from > to || to > text.length() {
        return Vec::new();
    }
    let word = NSRange::from(from..to);
    let language = check::language(&text, word);
    NSSpellChecker::sharedSpellChecker()
        .guessesForWordRange_inString_language_inSpellDocumentWithTag(
            word,
            &text,
            language.as_deref(),
            NO_DOCUMENT,
        )
        .map(|guesses| strings(&guesses))
        .unwrap_or_default()
}

/**
 * Adds a word to the user's system dictionary, for all apps.
 */
#[tauri::command]
pub fn learn_spelling(word: &str) {
    NSSpellChecker::sharedSpellChecker().learnWord(&NSString::from_str(word));
}

fn strings(array: &NSArray<NSString>) -> Vec<String> {
    array.iter().map(|string| string.to_string()).collect()
}

#[cfg(test)]
mod tests;
