use serde_json::{json, Map, Value};

/// The command catalog that HyprMac reads, also shipped as an app resource.
const CATALOG: &str = include_str!("../HyprTools.json");

pub type Params = Map<String, Value>;

/**
 * Answers one JSON-RPC line of the Hypr app protocol. Commands and their exact
 * fields come from the catalog; `run` executes a known command.
 */
pub fn reply(
    line: &str,
    run: impl FnOnce(&str, &Params) -> Result<Value, String>,
) -> Option<String> {
    let request: Value = match serde_json::from_str(line) {
        Ok(request) => request,
        Err(error) => return Some(failure(Value::Null, -32700, &error.to_string())),
    };
    let method = request["method"].as_str();
    let (Some(method), Some("2.0")) = (method, request["jsonrpc"].as_str()) else {
        return Some(failure(Value::Null, -32600, "Invalid request"));
    };
    let id = request.get("id")?.clone();
    let params = match request.get("params") {
        None => Params::new(),
        Some(Value::Object(params)) => params.clone(),
        Some(_) => return Some(failure(id, -32602, "Expected named parameters")),
    };
    Some(match answer(method, &params, run) {
        Ok(result) => json!({ "jsonrpc": "2.0", "id": id, "result": result }).to_string(),
        Err((code, message)) => failure(id, code, &message),
    })
}

fn answer(
    method: &str,
    params: &Params,
    run: impl FnOnce(&str, &Params) -> Result<Value, String>,
) -> Result<Value, (i32, String)> {
    let catalog: Value = serde_json::from_str(CATALOG).expect("valid command catalog");
    if method == "tools/catalog" {
        return match params.is_empty() {
            true => Ok(catalog),
            false => Err((-32602, "Expected no parameters".into())),
        };
    }
    let fields = catalog["commands"]
        .as_array()
        .and_then(|commands| commands.iter().find(|command| command["name"] == method))
        .and_then(|command| command["fields"].as_array())
        .ok_or((-32601, "Unknown method".into()))?;
    let known = |field: &Value| field.as_str().is_some_and(|name| params.contains_key(name));
    if fields.len() != params.len() || !fields.iter().all(known) {
        return Err((-32602, "Invalid parameters".into()));
    }
    run(method, params).map_err(|message| (-32000, message))
}

fn failure(id: Value, code: i32, message: &str) -> String {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } }).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn call(line: &str) -> Value {
        let reply = reply(line, |method, params| match method {
            "paper.open" => Ok(params["path"].clone()),
            _ => Err("failed".into()),
        });
        serde_json::from_str(&reply.unwrap()).unwrap()
    }

    #[test]
    fn serves_the_catalog_and_runs_known_commands() {
        let catalog = call(r#"{"jsonrpc":"2.0","id":1,"method":"tools/catalog","params":{}}"#);
        assert_eq!(catalog["result"]["bundleIdentifier"], "com.justpaper.app");
        let opened =
            call(r#"{"jsonrpc":"2.0","id":7,"method":"paper.open","params":{"path":"/a"}}"#);
        assert_eq!(opened, json!({ "jsonrpc": "2.0", "id": 7, "result": "/a" }));
    }

    #[test]
    fn rejects_broken_unknown_and_incomplete_requests() {
        let code = |line: &str| call(line)["error"]["code"].clone();
        assert_eq!(code("{"), -32700);
        assert_eq!(code(r#"{"id":1,"method":"paper.new"}"#), -32600);
        assert_eq!(
            code(r#"{"jsonrpc":"2.0","id":1,"method":"paper.x"}"#),
            -32601
        );
        assert_eq!(
            code(r#"{"jsonrpc":"2.0","id":1,"method":"paper.open"}"#),
            -32602
        );
        assert_eq!(
            code(r#"{"jsonrpc":"2.0","id":1,"method":"paper.new","params":[]}"#),
            -32602
        );
        assert_eq!(
            code(r#"{"jsonrpc":"2.0","id":1,"method":"paper.new"}"#),
            -32000
        );
        assert!(
            reply(r#"{"jsonrpc":"2.0","method":"paper.new"}"#, |_, _| Ok(
                Value::Null
            ))
            .is_none()
        );
    }
}
