use serde::Deserialize;
use std::{
    fs,
    path::PathBuf,
    sync::{Mutex, MutexGuard},
};
use stocktake_core::{
    parse_inventory_csv, parse_unstructured_text, validate_workspace, InventoryItem, Workspace,
};
use tauri::{AppHandle, Manager};

mod agents;
mod reports;

struct AppState {
    operation: Mutex<()>,
}

fn lock_operation(state: &AppState) -> Result<MutexGuard<'_, ()>, String> {
    state
        .operation
        .lock()
        .map_err(|_| "The local workspace is unavailable because its lock was poisoned.".into())
}

fn workspace_path(app: &AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("Could not locate local app storage: {error}"))?;
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Could not create local app storage: {error}"))?;
    Ok(directory.join("workspace.json"))
}

#[tauri::command]
fn load_workspace(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) -> Result<Option<Workspace>, String> {
    let _guard = lock_operation(&state)?;
    let path = workspace_path(&app)?;
    match fs::read_to_string(path) {
        Ok(data) => {
            let workspace: Workspace = serde_json::from_str(&data)
                .map_err(|error| format!("Could not read saved workspace: {error}"))?;
            validate_workspace(&workspace).map_err(|error| error.to_string())?;
            Ok(Some(workspace))
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!("Could not read saved workspace: {error}")),
    }
}

#[tauri::command]
fn save_workspace(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    workspace: Workspace,
) -> Result<(), String> {
    let _guard = lock_operation(&state)?;
    validate_workspace(&workspace).map_err(|error| error.to_string())?;
    let path = workspace_path(&app)?;
    let data = serde_json::to_vec_pretty(&workspace)
        .map_err(|error| format!("Could not serialize workspace: {error}"))?;
    fs::write(path, data).map_err(|error| format!("Could not save workspace: {error}"))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImportRequest {
    text: String,
    format: String,
}

#[tauri::command]
fn normalize_import(request: ImportRequest) -> Result<Vec<InventoryItem>, String> {
    let items = match request.format.to_ascii_lowercase().as_str() {
        "csv" => parse_inventory_csv(&request.text).map_err(|error| error.to_string()),
        "txt" | "text" | "md" => {
            parse_unstructured_text(&request.text).map_err(|error| error.to_string())
        }
        "json" => serde_json::from_str::<Vec<InventoryItem>>(&request.text)
            .map_err(|error| format!("Invalid inventory JSON: {error}"))
            .and_then(|items| {
                let workspace = Workspace {
                    items: items.clone(),
                    ..Workspace::default()
                };
                validate_workspace(&workspace)
                    .map_err(|error| error.to_string())
                    .map(|()| items)
            }),
        other => return Err(format!("Unsupported import format: {other}")),
    };
    items
}

#[tauri::command]
fn load_ai_settings(app: AppHandle) -> Result<agents::PublicAiSettings, String> {
    agents::load_settings(&app)
}

#[tauri::command]
fn save_ai_settings(
    app: AppHandle,
    settings: agents::AiSettingsRequest,
) -> Result<agents::PublicAiSettings, String> {
    agents::save_settings(&app, settings)
}

#[tauri::command]
async fn test_mcp_connection(app: AppHandle) -> Result<String, String> {
    agents::test_mcp_connection(&app).await
}

#[tauri::command]
async fn run_inventory_agents(
    app: AppHandle,
    request: agents::AgentRequest,
) -> Result<agents::AgentReport, String> {
    agents::run(&app, request).await
}

#[tauri::command]
fn export_report(request: reports::ReportRequest) -> Result<(), String> {
    reports::export(request)
}

pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            operation: Mutex::new(()),
        })
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            save_workspace,
            normalize_import,
            load_ai_settings,
            save_ai_settings,
            test_mcp_connection,
            run_inventory_agents,
            export_report
        ])
        .run(tauri::generate_context!())
        .expect("Failed to run the Stocktake desktop application");
}

#[cfg(test)]
mod tests {
    use super::normalize_import;
    use super::ImportRequest;

    #[test]
    fn import_command_dispatches_csv_and_reports_unsupported_formats() {
        let csv = normalize_import(ImportRequest {
            text: "sku,description,quantity,unit_cost\nA-1,Widget,2,3\n".into(),
            format: "csv".into(),
        })
        .unwrap();
        assert_eq!(csv[0].sku, "A-1");

        let error = normalize_import(ImportRequest {
            text: String::new(),
            format: "exe".into(),
        })
        .unwrap_err();
        assert!(error.contains("Unsupported import format"));
    }
}
