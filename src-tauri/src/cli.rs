use std::{
    env,
    io::{self, IsTerminal},
    path::{Path, PathBuf},
    process::ExitCode,
};

use crate::target::Target;

const HELP: &str = "\
JustPaper – Texteditor auf einem Blatt Papier

Aufruf: justpaper [Datei[:Zeile] | Ordner] ...

  -h, --help      diese Hilfe
  -V, --version   Version anzeigen

Eine fehlende Datei wird leer angelegt. Läuft JustPaper schon, öffnet sich
die Datei dort.";

pub enum Start {
    /// Run the app in this process and open these targets.
    App(Vec<Target>),
    /// The command is done, usually because a running app took over.
    Done(ExitCode),
}

/**
 * Decides whether this process is the app or a terminal command. A command
 * hands its files to the running app, starting the installed one if needed.
 */
pub fn start() -> Start {
    let arguments: Vec<String> = env::args().skip(1).collect();
    match arguments.first().map(String::as_str) {
        Some("-h" | "--help") => return finish(HELP),
        Some("-V" | "--version") => return finish(env!("CARGO_PKG_VERSION")),
        Some(flag) if flag.starts_with('-') => {
            return fail(&format!("Unbekannte Option: {flag}"));
        }
        _ => {}
    }
    let base = env::current_dir().unwrap_or_default();
    let targets = arguments
        .iter()
        .map(|argument| Target::resolve(argument, &base))
        .collect::<Result<Vec<_>, _>>();
    let targets = match targets {
        Ok(targets) => targets,
        Err(message) => return fail(&message),
    };
    let bundle = env::current_exe()
        .and_then(|path| path.canonicalize())
        .ok()
        .and_then(|path| bundle_of(&path));
    let typed = bundle.is_some() && io::stdout().is_terminal();
    if targets.is_empty() && !typed {
        return Start::App(targets);
    }
    hand_over(targets, bundle.as_deref())
}

/// The `.app` folder that contains `executable`.
fn bundle_of(executable: &Path) -> Option<PathBuf> {
    executable
        .ancestors()
        .find(|path| path.extension().is_some_and(|extension| extension == "app"))
        .map(Path::to_path_buf)
}

#[cfg(unix)]
fn hand_over(targets: Vec<Target>, bundle: Option<&Path>) -> Start {
    use crate::control::CallError;
    use std::{process::Command, thread, time::Duration};

    const START_ATTEMPTS: u32 = 100;
    const START_PAUSE: Duration = Duration::from_millis(100);

    let mut result = send(&targets);
    if let (Err(CallError::Unavailable), Some(bundle)) = (&result, bundle) {
        let opened = Command::new("/usr/bin/open").arg("-a").arg(bundle).status();
        if !opened.is_ok_and(|status| status.success()) {
            return fail("JustPaper lässt sich nicht starten.");
        }
        for _ in 0..START_ATTEMPTS {
            thread::sleep(START_PAUSE);
            result = send(&targets);
            if !matches!(result, Err(CallError::Unavailable)) {
                break;
            }
        }
    }
    match result {
        Ok(()) => Start::Done(ExitCode::SUCCESS),
        Err(CallError::Rejected(message)) => fail(&message),
        Err(CallError::Unavailable) if bundle.is_some() => fail("JustPaper antwortet nicht."),
        Err(CallError::Unavailable) => Start::App(targets),
    }
}

#[cfg(not(unix))]
fn hand_over(targets: Vec<Target>, _bundle: Option<&Path>) -> Start {
    Start::App(targets)
}

#[cfg(unix)]
fn send(targets: &[Target]) -> Result<(), crate::control::CallError> {
    use crate::control;
    use serde_json::json;

    let directory = control::directory();
    if targets.is_empty() {
        return control::call(&directory, "paper.show", json!({})).map(|_| ());
    }
    for target in targets {
        control::call(
            &directory,
            "paper.open",
            json!({ "path": target.to_string() }),
        )?;
    }
    Ok(())
}

fn finish(text: &str) -> Start {
    println!("{text}");
    Start::Done(ExitCode::SUCCESS)
}

fn fail(message: &str) -> Start {
    eprintln!("justpaper: {message}");
    Start::Done(ExitCode::FAILURE)
}

#[test]
fn finds_the_bundle_around_the_executable() {
    let bundle = |path: &str| bundle_of(Path::new(path));
    assert_eq!(
        bundle("/Applications/JustPaper.app/Contents/MacOS/justpaper"),
        Some(PathBuf::from("/Applications/JustPaper.app"))
    );
    assert_eq!(bundle("/usr/bin/justpaper"), None);
}
