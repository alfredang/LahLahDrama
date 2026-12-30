// The window shows a page from this computer's own server, so each command it may call has to be named here
// and allowed for that address in main.rs.
fn main() {
    let commands = tauri_build::AppManifest::new().commands(&["update_state", "update_check", "update_download", "update_install", "update_set_auto"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands)).expect("tauri build");
}
