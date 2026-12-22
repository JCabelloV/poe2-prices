fn main() {
    // Declararlos hace que la ventana solo pueda llamar a los que permita capabilities/.
    let commands = tauri_build::AppManifest::new().commands(&[
        "watch_clipboard",
        "fetch_json",
        "read_cache",
        "write_cache",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))
        .expect("configuración de Tauri no válida");
}
