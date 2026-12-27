use std::{
    fs::{self, DirBuilder, File, Permissions},
    io::{self, BufRead, BufReader, Read, Write},
    os::unix::{
        fs::{DirBuilderExt, MetadataExt, PermissionsExt},
        net::{UnixListener, UnixStream},
    },
    path::{Path, PathBuf},
    thread,
    time::Duration,
};

use serde_json::{json, Value};
use tauri::{AppHandle, Runtime};

use crate::{
    protocol::{self, Params},
    target::Target,
    windows,
};

const MAX_LINE_BYTES: u64 = 1024 * 1024;
const TIMEOUT: Duration = Duration::from_secs(5);

pub enum CallError {
    /// No running JustPaper answered.
    Unavailable,
    Rejected(String),
}

/// Development builds stay apart from the installed app.
pub fn directory() -> PathBuf {
    let name = match cfg!(debug_assertions) {
        true => ".justpaper-dev",
        false => ".justpaper",
    };
    std::env::home_dir().unwrap_or_default().join(name)
}

/// Accept commands from other apps of the same user for as long as we run.
pub fn serve<R: Runtime>(app: AppHandle<R>) -> io::Result<()> {
    listen(&directory(), move |line| {
        protocol::reply(line, |method, params| run(&app, method, params))
    })
}

fn run<R: Runtime>(app: &AppHandle<R>, method: &str, params: &Params) -> Result<Value, String> {
    let result = match method {
        "paper.status" => return Ok(json!({ "windows": windows::status(app) })),
        "paper.open" => {
            let text = params["path"].as_str().ok_or("Expected a path")?;
            windows::open(app, Target::resolve(text, Path::new("/"))?)
        }
        "paper.new" => windows::create(app, None),
        "paper.show" => windows::show(app),
        _ => return Err("Unknown method".into()),
    };
    result
        .map(|()| json!({ "ok": true }))
        .map_err(|error| error.to_string())
}

/// Publish the socket only once it is private and answers. The lock keeps a
/// second instance from taking it over.
fn listen(
    directory: &Path,
    handler: impl Fn(&str) -> Option<String> + Clone + Send + 'static,
) -> io::Result<()> {
    if let Err(error) = DirBuilder::new().mode(0o700).create(directory) {
        if error.kind() != io::ErrorKind::AlreadyExists {
            return Err(error);
        }
    }
    let info = fs::symlink_metadata(directory)?;
    if !info.is_dir() || info.mode() & 0o077 != 0 {
        return Err(io::Error::other(
            "expected a private directory with mode 0700",
        ));
    }
    let lock = File::create(directory.join("server.lock"))?;
    lock.try_lock()?;
    let draft = directory.join("control.next");
    let _ = fs::remove_file(&draft);
    let listener = UnixListener::bind(&draft)?;
    fs::set_permissions(&draft, Permissions::from_mode(0o600))?;
    fs::rename(&draft, directory.join("control.sock"))?;
    thread::spawn(move || {
        let _lock = lock;
        for client in listener.incoming().flatten() {
            let handler = handler.clone();
            thread::spawn(move || serve_client(client, handler));
        }
    });
    Ok(())
}

/// One request and one reply per connection.
fn serve_client(
    mut client: UnixStream,
    handler: impl Fn(&str) -> Option<String>,
) -> io::Result<()> {
    if let Some(reply) = handler(&read_line(&client)?) {
        writeln!(client, "{reply}")?;
    }
    Ok(())
}

fn read_line(stream: &UnixStream) -> io::Result<String> {
    stream.set_read_timeout(Some(TIMEOUT))?;
    let mut line = String::new();
    BufReader::new(stream.take(MAX_LINE_BYTES)).read_line(&mut line)?;
    Ok(line)
}

/**
 * Sends one command to the instance that serves `directory`.
 */
pub fn call(directory: &Path, method: &str, params: Value) -> Result<Value, CallError> {
    let request = json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params });
    let line = UnixStream::connect(directory.join("control.sock"))
        .and_then(|mut stream| {
            writeln!(stream, "{request}")?;
            read_line(&stream)
        })
        .map_err(|_| CallError::Unavailable)?;
    let mut reply: Value = serde_json::from_str(&line).map_err(|_| CallError::Unavailable)?;
    match reply["error"]["message"].as_str() {
        Some(message) => Err(CallError::Rejected(message.into())),
        None => Ok(reply["result"].take()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn echo(line: &str) -> Option<String> {
        protocol::reply(line, |method, params| match method {
            "paper.open" => Ok(params["path"].clone()),
            _ => Err("no window".into()),
        })
    }

    #[test]
    fn answers_over_a_private_socket_and_refuses_a_second_server() {
        let root = tempdir().unwrap();
        let directory = root.path().join("app");
        let unavailable = call(&directory, "paper.new", json!({}));
        assert!(matches!(unavailable, Err(CallError::Unavailable)));

        listen(&directory, echo).unwrap();
        let mode = |name: &str| fs::metadata(directory.join(name)).unwrap().mode() & 0o777;
        assert_eq!((mode(""), mode("control.sock")), (0o700, 0o600));
        let opened = call(&directory, "paper.open", json!({ "path": "/ä b.md:3" }));
        assert_eq!(opened.ok(), Some(json!("/ä b.md:3")));
        let rejected = call(&directory, "paper.new", json!({}));
        assert!(matches!(rejected, Err(CallError::Rejected(message)) if message == "no window"));
        assert!(listen(&directory, echo).is_err());
    }

    #[test]
    fn refuses_a_directory_that_others_can_enter() {
        let root = tempdir().unwrap();
        let directory = root.path().join("open");
        fs::create_dir(&directory).unwrap();
        fs::set_permissions(&directory, Permissions::from_mode(0o755)).unwrap();
        assert!(listen(&directory, echo).is_err());
    }
}
