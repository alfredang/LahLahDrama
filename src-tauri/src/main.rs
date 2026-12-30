// The desktop shell. It starts the bundled LahLah Drama server (the same code `npm start` runs,
// compiled into one program) on a free port on this computer, and shows it in a window.
#![cfg_attr(all(not(debug_assertions), target_os = "windows"), windows_subsystem = "windows")]

mod updates;

use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{ipc::CapabilityBuilder, webview::DownloadEvent, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

struct Server(Mutex<Child>);

/// A GUI app on macOS starts with a bare PATH, so ask the user's login shell for theirs:
/// that is where `claude`, `codex`, `ffmpeg` and `higgsfield` live.
fn search_path() -> String {
    let own = std::env::var("PATH").unwrap_or_default();
    if cfg!(windows) {
        return own;
    }
    let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".into());
    let found = Command::new(shell)
        .args(["-lic", "printf '__LLD__%s__LLD__' \"$PATH\""])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()
        .and_then(|o| String::from_utf8_lossy(&o.stdout).split("__LLD__").nth(1).map(str::to_string))
        .unwrap_or_default();
    format!("{found}:{own}")
}

fn on_path(path: &str, name: &str) -> bool {
    // Windows installs command line tools as claude.exe or claude.cmd.
    let names: &[&str] = if cfg!(windows) { &[".exe", ".cmd"] } else { &[""] };
    std::env::split_paths(path).any(|d| names.iter().any(|ext| d.join(format!("{name}{ext}")).is_file()))
}

fn start_server(root: PathBuf, series: PathBuf, port: u16) -> std::io::Result<Child> {
    let program = std::env::current_exe()?.with_file_name(if cfg!(windows) { "lahlah-server.exe" } else { "lahlah-server" });
    let path = search_path();
    let mut cmd = Command::new(program);
    cmd.arg("--prod")
        .env("PATH", &path)
        .env("PORT", port.to_string())
        .env("LAHLAH_ROOT", root)
        .env("LAHLAH_DRAMA_HOME", &series)
        .env("LAHLAH_WATCH_STDIN", "1")
        .current_dir(&series)
        .stdin(Stdio::piped()); // closes when this app goes away, which stops the server
    if on_path(&path, "claude") {
        cmd.env("LAHLAH_DEFAULT_WRITER", "claude-code");
    } else if on_path(&path, "codex") {
        cmd.env("LAHLAH_DEFAULT_WRITER", "codex");
    }
    if on_path(&path, "codex") {
        cmd.env("LAHLAH_DEFAULT_IMAGE", "codex-image");
    }
    // Without this, Windows opens a black console window beside the app.
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd.spawn()
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            updates::update_state,
            updates::update_check,
            updates::update_download,
            updates::update_install,
            updates::update_set_auto
        ])
        .setup(|app| {
            updates::start(app.handle());
            let series = app.path().home_dir()?.join("LahLah Drama");
            std::fs::create_dir_all(&series)?;
            let port = TcpListener::bind("127.0.0.1:0")?.local_addr()?.port();
            let child = start_server(app.path().resource_dir()?, series, port)?;
            app.manage(Server(Mutex::new(child)));

            let started = Instant::now();
            while TcpStream::connect(("127.0.0.1", port)).is_err() {
                if started.elapsed() > Duration::from_secs(20) {
                    return Err("The LahLah Drama server did not start.".into());
                }
                std::thread::sleep(Duration::from_millis(80));
            }

            let downloads = app.path().download_dir()?;
            // The page may use the update commands and nothing else, and only from this server's own port.
            app.add_capability(
                CapabilityBuilder::new("updates")
                    .window("main")
                    .remote(format!("http://127.0.0.1:{port}/*"))
                    .permission("allow-update-state")
                    .permission("allow-update-check")
                    .permission("allow-update-download")
                    .permission("allow-update-install")
                    .permission("allow-update-set-auto"),
            )?;
            let url = format!("http://127.0.0.1:{port}/").parse()?;
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("LahLah Drama")
                .inner_size(1440.0, 900.0)
                .min_inner_size(1100.0, 680.0)
                .center()
                .disable_drag_drop_handler()
                // Only this app's own pages; web links open in the browser.
                .on_navigation(|url| {
                    let local = url.host_str() == Some("127.0.0.1");
                    if !local && matches!(url.scheme(), "http" | "https") {
                        let _ = Command::new(if cfg!(windows) { "explorer" } else { "open" }).arg(url.as_str()).spawn();
                    }
                    local || url.scheme() == "about"
                })
                // Export CSV and script.txt land in Downloads.
                .on_download(move |_, event| {
                    if let DownloadEvent::Requested { destination, .. } = event {
                        if let Some(name) = destination.file_name() {
                            *destination = downloads.join(name);
                        }
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building LahLah Drama");

    app.run(|app, event| {
        if let RunEvent::Exit = event {
            if let Some(server) = app.try_state::<Server>() {
                if let Ok(mut child) = server.0.lock() {
                    let _ = child.kill();
                    let _ = child.wait(); // Windows cannot replace a program that is still running
                }
            }
            updates::finish(app);
        }
    });
}
