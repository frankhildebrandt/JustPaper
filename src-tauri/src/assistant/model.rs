use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::{codex::Access, failure::Failure};

/// How long Codex thinks. It knows more levels, which JustPaper leaves out.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Effort {
    Low,
    Medium,
    High,
    Xhigh,
    Max,
}

impl Effort {
    pub fn name(self) -> &'static str {
        match self {
            Self::Low => "low",
            Self::Medium => "medium",
            Self::High => "high",
            Self::Xhigh => "xhigh",
            Self::Max => "max",
        }
    }
}

/// What the user chose instead of leaving it to Codex.
#[derive(Default, Deserialize)]
pub struct Choice {
    pub model: Option<String>,
    pub effort: Option<Effort>,
}

impl Choice {
    /// The chosen model, unless its name could mean something else to Codex.
    pub fn model(&self) -> Option<&str> {
        self.model.as_deref().filter(|name| is_model_name(name))
    }
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Model {
    name: String,
    title: String,
    efforts: Vec<Effort>,
}

impl Model {
    fn read(entry: &Value) -> Option<Self> {
        let name = entry["slug"].as_str().filter(|name| is_model_name(name))?;
        let levels = entry["supported_reasoning_levels"].as_array()?;
        Some(Self {
            name: name.into(),
            title: entry["display_name"].as_str().unwrap_or(name).into(),
            efforts: levels
                .iter()
                .filter_map(|level| Effort::deserialize(&level["effort"]).ok())
                .collect(),
        })
    }
}

/// Reads what `codex debug models` prints: the models that `access` may use.
/// Codex may print notes before the catalog.
pub fn read_models(output: &[u8], access: Access) -> Result<Vec<Model>, Failure> {
    let catalog: Vec<_> = output
        .split_inclusive(|byte| *byte == b'\n')
        .skip_while(|line| !line.starts_with(b"{"))
        .collect();
    let catalog: Value = serde_json::from_slice(&catalog.concat())?;
    let models: Vec<_> = catalog["models"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|entry| entry["visibility"] == "list")
        .filter(|entry| access == Access::Subscription || entry["supported_in_api"] == true)
        .filter_map(Model::read)
        .collect();
    if models.is_empty() {
        return Err(Failure::Other("Codex nennt keine Modelle.".into()));
    }
    Ok(models)
}

/// A leading dash would turn the name into an option.
fn is_model_name(name: &str) -> bool {
    name.starts_with(|first: char| first.is_ascii_alphanumeric())
        && name
            .chars()
            .all(|letter| letter.is_ascii_alphanumeric() || ".-_".contains(letter))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn entry(slug: &str, visibility: &str, in_api: bool) -> Value {
        let levels = ["low", "xhigh", "max", "ultra", "persistent"];
        json!({
            "slug": slug,
            "display_name": slug.to_uppercase(),
            "visibility": visibility,
            "supported_in_api": in_api,
            "supported_reasoning_levels": levels.map(|effort| json!({ "effort": effort })),
        })
    }

    fn names(catalog: &Value, access: Access) -> Vec<String> {
        let models = read_models(catalog.to_string().as_bytes(), access).unwrap();
        models.into_iter().map(|model| model.name).collect()
    }

    #[test]
    fn offers_listed_models_that_the_access_may_use() {
        let catalog = json!({ "models": [
            entry("gpt-6.3-astra", "list", true),
            entry("gpt-plan", "list", false),
            entry("gpt-secret", "hide", true),
            entry("--oss", "list", true),
            { "slug": "gpt-odd", "visibility": "list", "supported_in_api": true },
        ]});
        assert_eq!(
            names(&catalog, Access::Subscription),
            ["gpt-6.3-astra", "gpt-plan"]
        );
        assert_eq!(names(&catalog, Access::Api), ["gpt-6.3-astra"]);
    }

    #[test]
    fn skips_the_notes_before_the_catalog() {
        let catalog = json!({ "models": [entry("gpt-6", "list", true)] });
        for catalog in [catalog.to_string(), format!("{catalog:#}")] {
            let output = format!("WARNING: {{old}} settings\n\n{catalog}\n");
            assert_eq!(
                read_models(output.as_bytes(), Access::Api).unwrap().len(),
                1
            );
        }
    }

    #[test]
    fn leaves_out_levels_that_justpaper_does_not_offer() {
        let model = Model::read(&entry("gpt-6", "list", true)).unwrap();
        assert_eq!(model.title, "GPT-6");
        assert_eq!(model.efforts, [Effort::Low, Effort::Xhigh, Effort::Max]);
        assert_eq!(
            serde_json::to_value(model.efforts).unwrap(),
            json!(["low", "xhigh", "max"])
        );
    }

    #[test]
    fn reports_an_unexpected_catalog() {
        for catalog in ["", "usage: codex", "[]", "{}", r#"{"models":[]}"#] {
            assert!(read_models(catalog.as_bytes(), Access::Api).is_err());
        }
    }

    #[test]
    fn takes_only_plain_model_names() {
        assert!(is_model_name("gpt-5.6_sol"));
        for name in [
            "", "-c", "--oss", "a b", "a\"b", "a\nb", "a=b", "a;b", "a/b", "ä",
        ] {
            assert!(!is_model_name(name), "{name}");
        }
    }
}
