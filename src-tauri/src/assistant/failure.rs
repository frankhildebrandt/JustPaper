use serde::Serialize;

/// Why a request brought no answer. The frontend words it for the user.
#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum Failure {
    /// Codex is not installed.
    Missing,
    SignedOut,
    /// OpenAI does not accept the key or the sign-in.
    Rejected,
    /// OpenAI does not accept the model or how long it should think.
    Model,
    Cancelled,
    TimedOut,
    Other(String),
}

impl<E: std::error::Error> From<E> for Failure {
    fn from(error: E) -> Self {
        Self::Other(error.to_string())
    }
}
