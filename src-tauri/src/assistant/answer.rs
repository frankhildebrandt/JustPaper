use serde::Serialize;
use serde_json::Value;

use super::failure::Failure;

/// What Codex does while it only reads and searches. Anything else, such as a
/// shell command, ends the request.
const HARMLESS_ITEMS: [&str; 5] = [
    "agent_message",
    "reasoning",
    "web_search",
    "tool_call",
    "error",
];

/// How OpenAI words that a model or an effort is not available.
const MODEL_COMPLAINTS: [&str; 5] = [
    "model_not_found",
    "does not exist or you do not have access",
    "model is not supported",
    "requires a newer version of Codex",
    "reasoning.effort",
];

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Answer {
    pub text: String,
    /// The addresses that the web search really returned.
    pub found: Vec<String>,
}

impl Answer {
    /**
     * Takes in one line of the event stream of `codex exec --json`. The last
     * message counts, because earlier ones only report progress.
     */
    pub fn hear(&mut self, line: &str) -> Result<(), Failure> {
        let Ok(event) = serde_json::from_str::<Value>(line) else {
            return Ok(());
        };
        match event["type"].as_str() {
            Some("item.started" | "item.completed") => self.take_item(&event["item"]),
            Some("turn.failed") => Err(failure_of(text_of(&event["error"]["message"]))),
            _ => Ok(()),
        }
    }

    /// Returns the answer; without one, the failure quotes the `complaint` of Codex.
    pub fn finish(self, complaint: &str) -> Result<Self, Failure> {
        if self.text.is_empty() {
            return Err(failure_of(format!(
                "Codex hat nichts geantwortet. Oft hilft ein Update von Codex. {complaint}"
            )));
        }
        Ok(self)
    }

    fn take_item(&mut self, item: &Value) -> Result<(), Failure> {
        let kind = text_of(&item["type"]);
        if !HARMLESS_ITEMS.contains(&kind.as_str()) {
            return Err(Failure::Other(format!(
                "Codex wollte mehr als lesen: {kind}"
            )));
        }
        match kind.as_str() {
            "agent_message" => self.text = text_of(&item["text"]),
            "web_search" => collect_urls(item, &mut self.found),
            _ => {}
        }
        Ok(())
    }
}

/// Tells from the `message` of Codex what the user can do about it.
pub fn failure_of(message: String) -> Failure {
    if message.contains("401 Unauthorized") {
        Failure::Rejected
    } else if MODEL_COMPLAINTS.iter().any(|text| message.contains(text)) {
        Failure::Model
    } else {
        Failure::Other(message)
    }
}

fn text_of(value: &Value) -> String {
    value.as_str().unwrap_or_default().to_owned()
}

fn collect_urls(value: &Value, urls: &mut Vec<String>) {
    match value {
        Value::Array(items) => items.iter().for_each(|item| collect_urls(item, urls)),
        Value::Object(fields) => {
            if let Some(url) = fields.get("url").and_then(Value::as_str) {
                urls.push(url.to_owned());
            }
            fields.values().for_each(|field| collect_urls(field, urls));
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hear(lines: &[&str]) -> Result<Answer, Failure> {
        let mut answer = Answer::default();
        for line in lines {
            answer.hear(line)?;
        }
        answer.finish("")
    }

    #[test]
    fn keeps_the_last_message_and_every_address_found() {
        let answer = hear(&[
            r#"{"type":"turn.started"}"#,
            r#"{"type":"item.completed","item":{"type":"agent_message","text":"Ich suche."}}"#,
            r#"{"type":"item.completed","item":{"type":"web_search","results":[{"url":"https://a.org/1"}]}}"#,
            r#"{"type":"item.completed","item":{"type":"web_search","action":{"type":"open_page","url":"https://b.org"}}}"#,
            r#"{"type":"item.completed","item":{"type":"agent_message","text":"{}"}}"#,
            "not json",
        ]);
        assert_eq!(
            answer.unwrap(),
            Answer {
                text: "{}".into(),
                found: vec!["https://a.org/1".into(), "https://b.org".into()],
            }
        );
    }

    #[test]
    fn stops_when_codex_runs_a_command() {
        let answer = hear(&[
            r#"{"type":"item.started","item":{"type":"command_execution","command":"ls"}}"#,
            r#"{"type":"item.completed","item":{"type":"agent_message","text":"{}"}}"#,
        ]);
        assert!(matches!(answer, Err(Failure::Other(_))));
    }

    #[test]
    fn reports_a_failed_or_empty_turn() {
        let limit = r#"{"type":"turn.failed","error":{"message":"usage limit"}}"#;
        assert_eq!(hear(&[limit]), Err(Failure::Other("usage limit".into())));
        let key = r#"{"type":"turn.failed","error":{"message":"unexpected status 401 Unauthorized: Incorrect API key"}}"#;
        assert_eq!(hear(&[key]), Err(Failure::Rejected));
        assert!(hear(&[]).is_err());
    }

    #[test]
    fn tells_a_rejected_model_from_other_failures() {
        for (message, failure) in [
            (
                "The 'gpt-6' model is not supported when using Codex with a ChatGPT account.",
                Failure::Model,
            ),
            (
                "The model `gpt-6` does not exist or you do not have access to it.",
                Failure::Model,
            ),
            (
                "Rate limit reached for gpt-6",
                Failure::Other("Rate limit reached for gpt-6".into()),
            ),
        ] {
            let event =
                serde_json::json!({ "type": "turn.failed", "error": { "message": message } });
            assert_eq!(hear(&[&event.to_string()]), Err(failure));
        }
    }
}
