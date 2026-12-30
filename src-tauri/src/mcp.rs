use serde_json::{json, Value};
use std::{
    env, fs,
    io::{self, BufRead, Write},
    path::PathBuf,
};
use stocktake_core::{analyze_portfolio, Workspace};

fn workspace_path() -> Result<PathBuf, String> {
    if let Some(path) = env::var_os("STOCKTAKE_DATA_DIR") {
        return Ok(PathBuf::from(path).join("workspace.json"));
    }
    #[cfg(windows)]
    let base = env::var_os("APPDATA").map(PathBuf::from);
    #[cfg(not(windows))]
    let base = env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .or_else(|| env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share")));
    base.map(|path| path.join("com.stocktake.inventory-audit/workspace.json"))
        .ok_or_else(|| "Could not locate Stocktake's local workspace.".into())
}

fn load_workspace() -> Result<Workspace, String> {
    let path = workspace_path()?;
    match fs::read_to_string(path) {
        Ok(content) => serde_json::from_str(&content)
            .map_err(|error| format!("Could not read Stocktake workspace: {error}")),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Workspace::default()),
        Err(error) => Err(format!("Could not read Stocktake workspace: {error}")),
    }
}

fn tool_definitions() -> Value {
    json!([
        {
            "name": "inventory_summary",
            "description": "Read aggregate inventory values and review counts from the local Stocktake workspace.",
            "inputSchema": {"type": "object", "properties": {}, "additionalProperties": false}
        },
        {
            "name": "review_flags",
            "description": "Read the deterministic audit flags for each inventory item. This tool does not change client data or auditor conclusions.",
            "inputSchema": {"type": "object", "properties": {}, "additionalProperties": false}
        }
    ])
}

fn call_tool(name: &str) -> Result<Value, String> {
    let workspace = load_workspace()?;
    let portfolio = analyze_portfolio(&workspace.items);
    match name {
        "inventory_summary" => Ok(json!({
            "totalItems": portfolio.total_items,
            "flaggedItems": portfolio.flagged_count,
            "closingValue": portfolio.closing_value,
            "potentialWriteDown": portfolio.potential_write_down,
            "turnover": portfolio.turnover
        })),
        "review_flags" => Ok(json!(portfolio
            .lines
            .iter()
            .map(|line| json!({
                "sku": line.item.sku,
                "description": line.item.description,
                "flags": line.metrics.flags
            }))
            .collect::<Vec<_>>())),
        _ => Err(format!("Unknown Stocktake tool: {name}")),
    }
}

fn response(id: Value, result: Value) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "result": result})
}

fn handle_message(message: Value) -> Option<Value> {
    let id = message.get("id").cloned();
    let method = message.get("method").and_then(Value::as_str)?;
    let params = message.get("params").cloned().unwrap_or(Value::Null);
    match method {
        "notifications/initialized" | "notifications/cancelled" => None,
        "initialize" => id.map(|id| {
            response(
                id,
                json!({
                    "protocolVersion": params.get("protocolVersion").and_then(Value::as_str).unwrap_or("2024-11-05"),
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": "stocktake", "version": env!("CARGO_PKG_VERSION")}
                }),
            )
        }),
        "ping" => id.map(|id| response(id, json!({}))),
        "tools/list" => id.map(|id| response(id, json!({"tools": tool_definitions()}))),
        "tools/call" => id.map(|id| {
            let name = params.get("name").and_then(Value::as_str).unwrap_or_default();
            match call_tool(name) {
                Ok(value) => response(
                    id,
                    json!({"content": [{"type": "text", "text": value.to_string()}]}),
                ),
                Err(error) => response(
                    id,
                    json!({"content": [{"type": "text", "text": error}], "isError": true}),
                ),
            }
        }),
        _ => id.map(|id| {
            json!({
                "jsonrpc": "2.0",
                "id": id,
                "error": {"code": -32601, "message": "Method not found"}
            })
        }),
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let stdin = io::stdin();
    let mut stdout = io::BufWriter::new(io::stdout().lock());
    for line in stdin.lock().lines() {
        let line = line?;
        let message: Value = match serde_json::from_str(&line) {
            Ok(message) => message,
            Err(error) => {
                writeln!(
                    stdout,
                    "{}",
                    json!({
                        "jsonrpc": "2.0",
                        "id": Value::Null,
                        "error": {"code": -32700, "message": format!("Parse error: {error}")}
                    })
                )?;
                stdout.flush()?;
                continue;
            }
        };
        if let Some(reply) = handle_message(message) {
            writeln!(stdout, "{reply}")?;
            stdout.flush()?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::handle_message;
    use serde_json::json;

    #[test]
    fn initializes_and_advertises_read_only_tools() {
        let initialized = handle_message(json!({
            "jsonrpc": "2.0",
            "id": 4,
            "method": "initialize",
            "params": {"protocolVersion": "2024-11-05"}
        }))
        .unwrap();
        assert_eq!(initialized["result"]["serverInfo"]["name"], "stocktake");

        let tools = handle_message(json!({
            "jsonrpc": "2.0",
            "id": 5,
            "method": "tools/list"
        }))
        .unwrap();
        assert_eq!(tools["result"]["tools"].as_array().unwrap().len(), 2);
    }

    #[test]
    fn notifications_are_not_answered() {
        assert!(handle_message(json!({
            "jsonrpc": "2.0",
            "method": "notifications/initialized"
        }))
        .is_none());
    }
}
