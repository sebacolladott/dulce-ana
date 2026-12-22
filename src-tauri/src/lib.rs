use tauri::Manager;

#[cfg(windows)]
mod local_server;

#[tauri::command]
async fn start_local_server(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(move || local_server::start(app))
            .await
            .map_err(|_| "No se pudo iniciar Dulce Ana en esta PC.".to_string())?
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        Err("El arranque integrado de Dulce Ana está disponible en Windows.".to_string())
    }
}

#[tauri::command]
fn updates_configured(app: tauri::AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|config| config.get("endpoints"))
        .and_then(|endpoints| endpoints.as_array())
        .is_some_and(|endpoints| !endpoints.is_empty())
}

fn reveal_main(app: &tauri::AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        if !main.is_visible().unwrap_or(false) {
            let _ = main.show();
            let _ = main.set_focus();
        }
    }
    for label in ["startup", "license"] {
        if let Some(window) = app.get_webview_window(label) {
            let _ = window.destroy();
        }
    }
}

#[cfg(windows)]
fn advance_after_splash(app: &tauri::AppHandle) {
    use std::sync::atomic::{AtomicBool, Ordering};
    use tauri::{WebviewUrl, WebviewWindowBuilder};

    static ADVANCED: AtomicBool = AtomicBool::new(false);
    if ADVANCED.swap(true, Ordering::AcqRel) {
        return;
    }

    let license = WebviewWindowBuilder::new(
        app,
        "license",
        WebviewUrl::App("index.html?window=license".into()),
    )
    .title("Licencia de uso de Dulce Ana")
    .inner_size(720.0, 600.0)
    .min_inner_size(400.0, 360.0)
    .center()
    .visible(false)
    .build();
    match license {
        Ok(window) => {
            let handle = app.clone();
            window.on_window_event(move |event| {
                if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
                    handle.exit(0);
                }
            });
            if let Some(splash) = app.get_webview_window("startup") {
                let _ = splash.destroy();
            }
            let handle = app.clone();
            tauri::async_runtime::spawn_blocking(move || {
                std::thread::sleep(std::time::Duration::from_secs(8));
                let main_thread = handle.clone();
                let _ = handle.run_on_main_thread(move || {
                    if main_thread
                        .get_webview_window("license")
                        .is_some_and(|window| !window.is_visible().unwrap_or(false))
                    {
                        reveal_main(&main_thread);
                    }
                });
            });
        }
        Err(_) => reveal_main(app),
    }
}

#[tauri::command]
async fn finish_startup(window: tauri::WebviewWindow) {
    #[cfg(windows)]
    if window.label() == "startup" {
        advance_after_splash(window.app_handle());
    }
    #[cfg(not(windows))]
    let _ = window;
}

#[tauri::command]
fn license_window_ready(window: tauri::WebviewWindow, accepted: bool) {
    if window.label() != "license" {
        return;
    }
    if accepted {
        reveal_main(window.app_handle());
    } else {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn show_startup(app: &tauri::AppHandle) {
    #[cfg(windows)]
    {
        use tauri::{WebviewUrl, WebviewWindowBuilder};

        let splash =
            WebviewWindowBuilder::new(app, "startup", WebviewUrl::App("startup.html".into()))
                .title("Iniciando Dulce Ana")
                .inner_size(600.0, 300.0)
                .center()
                .decorations(false)
                .shadow(false)
                .transparent(true)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .focused(false)
                .build();
        if splash.is_ok() {
            let handle = app.clone();
            // Reveal Dulce Ana even if the splash cannot signal that it finished.
            tauri::async_runtime::spawn_blocking(move || {
                std::thread::sleep(std::time::Duration::from_secs(4));
                advance_after_splash(&handle);
            });
        } else {
            let handle = app.clone();
            tauri::async_runtime::spawn_blocking(move || advance_after_splash(&handle));
        }
    }
    #[cfg(not(windows))]
    reveal_main(app);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                if window.is_visible().unwrap_or(false) {
                    let _ = window.set_focus();
                } else if let Some(license) = app.get_webview_window("license") {
                    if license.is_visible().unwrap_or(false) {
                        let _ = license.set_focus();
                    }
                }
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if updates_configured(app.handle().clone()) {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            #[cfg(windows)]
            {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn_blocking(move || {
                    if let Err(error) = local_server::start(handle) {
                        eprintln!("No se pudo iniciar Dulce Ana automáticamente: {error}");
                    }
                });
            }
            show_startup(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            updates_configured,
            start_local_server,
            finish_startup,
            license_window_ready
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_, event| {
            #[cfg(windows)]
            if matches!(event, tauri::RunEvent::Exit) {
                local_server::stop();
            }
        });
}
