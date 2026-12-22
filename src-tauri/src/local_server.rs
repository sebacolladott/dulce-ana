use std::{
    fs::{self, OpenOptions},
    io::Write,
    net::{Ipv4Addr, SocketAddr, TcpStream},
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tauri::AppHandle;
#[cfg(not(debug_assertions))]
use tauri::{Manager, path::BaseDirectory};

#[cfg(debug_assertions)]
const PORT: u16 = 38473;
#[cfg(not(debug_assertions))]
const PORT: u16 = 38475;
static BACKEND: Mutex<Option<Child>> = Mutex::new(None);

pub fn start(app: AppHandle) -> Result<(), String> {
    let mut backend = BACKEND.lock().map_err(|error| error.to_string())?;
    if let Some(child) = backend.as_mut() {
        if child
            .try_wait()
            .map_err(|error| error.to_string())?
            .is_none()
        {
            return Ok(());
        }
    }

    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, PORT));
    if TcpStream::connect_timeout(&address, Duration::from_millis(100)).is_ok() {
        return Err(format!(
            "El puerto {PORT} está ocupado. Cerrá la instancia anterior de Dulce Ana y reintentá."
        ));
    }

    let (node, entry, working_dir, data, web) = paths(app)?;
    fs::create_dir_all(&data)
        .map_err(|error| format!("No se pudo abrir la carpeta de datos: {error}"))?;
    let log = OpenOptions::new()
        .create(true)
        .append(true)
        .open(data.join("backend.log"))
        .map_err(|error| format!("No se pudo abrir el registro de Dulce Ana: {error}"))?;
    let errors = log.try_clone().map_err(|error| error.to_string())?;
    let mut env_file = std::ffi::OsString::from("--env-file-if-exists=");
    env_file.push(working_dir.join(".env"));
    let mut child = Command::new(node)
        .creation_flags(0x08000000)
        .arg(env_file)
        .arg(entry)
        .current_dir(working_dir)
        .env("PAN_DATA_DIR", data)
        .env("PAN_PORT", PORT.to_string())
        .env("PAN_STATIC_DIR", web)
        .env("PAN_MANAGED_BACKEND", "1")
        .stdin(Stdio::piped())
        .stdout(log)
        .stderr(errors)
        .spawn()
        .map_err(|error| format!("No se pudo iniciar el servicio integrado de Dulce Ana: {error}"))?;

    let deadline = Instant::now() + Duration::from_secs(8);
    while Instant::now() < deadline {
        if child
            .try_wait()
            .map_err(|error| error.to_string())?
            .is_some()
        {
            return Err(
                "El servicio integrado de Dulce Ana se cerró durante el arranque. Revisá backend.log."
                    .into(),
            );
        }
        if TcpStream::connect_timeout(&address, Duration::from_millis(100)).is_ok() {
            *backend = Some(child);
            return Ok(());
        }
        thread::sleep(Duration::from_millis(50));
    }
    stop_child(child);
    Err("El servicio integrado de Dulce Ana no respondió durante el arranque. Revisá backend.log.".into())
}

#[cfg(debug_assertions)]
fn paths(_app: AppHandle) -> Result<(PathBuf, PathBuf, PathBuf, PathBuf, PathBuf), String> {
    let source = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .ok_or("No se encontró la carpeta de desarrollo de Dulce Ana.")?;
    let data = std::env::var_os("PAN_DATA_DIR")
        .map(|directory| source.join(directory))
        .unwrap_or_else(|| source.join("data"));
    Ok((
        PathBuf::from("node.exe"),
        source.join("backend/index.js"),
        source.into(),
        data,
        source.join("dist"),
    ))
}

#[cfg(not(debug_assertions))]
fn paths(app: AppHandle) -> Result<(PathBuf, PathBuf, PathBuf, PathBuf, PathBuf), String> {
    let runtime = app
        .path()
        .resolve("pan-backend", BaseDirectory::Resource)
        .map_err(|error| format!("No se encontraron los archivos de Dulce Ana: {error}"))?;
    let data = match std::env::var_os("PAN_DATA_DIR") {
        Some(directory) => PathBuf::from(directory),
        None => app
            .path()
            .app_data_dir()
            .map_err(|error| format!("No se pudo ubicar la carpeta de datos: {error}"))?,
    };
    Ok((
        runtime.join("node.exe"),
        runtime.join("server.cjs"),
        data.clone(),
        data,
        runtime.join("web"),
    ))
}

pub fn stop() {
    if let Ok(mut backend) = BACKEND.lock() {
        if let Some(child) = backend.take() {
            stop_child(child);
        }
    }
}

fn stop_child(mut child: Child) {
    if let Some(mut stdin) = child.stdin.take() {
        let _ = stdin.write_all(b"shutdown\n");
    }
    let deadline = Instant::now() + Duration::from_secs(5);
    while Instant::now() < deadline {
        if matches!(child.try_wait(), Ok(Some(_))) {
            return;
        }
        thread::sleep(Duration::from_millis(50));
    }
    let _ = child.kill();
    let _ = child.wait();
}
