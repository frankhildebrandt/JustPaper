use objc2_foundation::{ns_string, NSDictionary, NSNumber, NSUserDefaults};

/**
 * Lets the web view check spelling and grammar. WebKit reads both switches when
 * its first view appears; as registered defaults they give way to whatever the
 * user picks later in the context menu.
 */
pub fn enable_by_default() {
    let on = NSNumber::new_bool(true);
    let switches = NSDictionary::from_slices(
        &[
            ns_string!("WebContinuousSpellCheckingEnabled"),
            ns_string!("WebGrammarCheckingEnabled"),
        ],
        &[on.as_ref(), on.as_ref()],
    );
    // SAFETY: both values are numbers, which are valid property list objects.
    unsafe { NSUserDefaults::standardUserDefaults().registerDefaults(&switches) };
}
