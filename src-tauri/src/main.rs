//! Solo lo que la ventana no puede hacer: portapapeles, red y disco. Sin reglas de negocio.
#![forbid(unsafe_op_in_unsafe_fn)]

mod cache;
mod clipboard;
mod prices;

use std::path::PathBuf;

use clipboard::{Clipboard, ClipboardEvent};
use serde_json::Value;
use tauri::{AppHandle, Manager, RunEvent, State, ipc::Channel};

#[tauri::command]
fn watch_clipboard(clipboard: State<'_, Clipboard>, on_event: Channel<ClipboardEvent>) {
    clipboard.watch(on_event);
}

#[tauri::command]
async fn fetch_json(client: State<'_, reqwest::Client>, url: String) -> Result<Value, String> {
    prices::fetch(&client, &url).await
}

#[tauri::command(async)]
fn read_cache(app: AppHandle, key: String) -> Result<Option<Value>, String> {
    Ok(cache::read(&cache_dir(&app)?, &key))
}

#[tauri::command(async)]
fn write_cache(app: AppHandle, key: String, value: Value) -> Result<(), String> {
    cache::write(&cache_dir(&app)?, &key, &value).map_err(|e| e.to_string())
}

fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_cache_dir().map_err(|e| e.to_string())
}

fn main() {
    let clipboard = Clipboard::default();
    tauri::Builder::default()
        .manage(clipboard.clone())
        .manage(prices::client().expect("el cliente HTTP no depende de nada externo"))
        .invoke_handler(tauri::generate_handler![
            watch_clipboard,
            fetch_json,
            read_cache,
            write_cache
        ])
        .build(tauri::generate_context!())
        .expect("no se pudo crear la ventana")
        .run(move |_, event| {
            if let RunEvent::Exit = event {
                clipboard.stop();
            }
        });
}
