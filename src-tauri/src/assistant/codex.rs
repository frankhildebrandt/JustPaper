use std::{
    env, fs, io,
    path::{Path, PathBuf},
    process::Stdio,
};

use serde::{Deserialize, Serialize};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::{Child, Command},
};

use super::{answer::Answer, failure::Failure};

/// Settings go into files because older versions of Codex lack the matching flags.
const CONFIG: &str = include_str!("codex.toml");
const WEB_CONFIG: &str = include_str!("codex-web.toml");
const WEB_PROFILE: &str = "web";

/// Apps started from the Finder do not see the search path of the terminal.
const PROGRAM_FOLDERS: [&str; 2] = ["/opt/homebrew/bin", "/usr/local/bin"];

#[cfg(windows)]
const PROGRAM_NAMES: [&str; 2] = ["codex.exe", "codex.cmd"];
#[cfg(not(windows))]
const PROGRAM_NAMES: [&str; 1] = ["codex"];

/// Who pays for the answers.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Access {
    Subscription,
    Api,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Account {
    Missing,
    SignedOut,
    SignedIn,
}

#[derive(Deserialize)]
pub struct Request {
    prompt: String,
    /// JSON schema that the answer follows.
    schema: serde_json::Value,
    /// Whether Codex may search the web.
    web: bool,
}

/**
 * Codex with a folder of its own for each kind of access. The user's Codex
 * settings, instructions, plugins, and sign-in stay out of it.
 */
pub struct Codex {
    program: PathBuf,
    search_path: Vec<PathBuf>,
    home: PathBuf,
}

impl Codex {
    pub fn new(data: &Path, user: &Path, access: Access) -> Result<Self, Failure> {
        let search_path = search_path(user);
        let program = find_program(&search_path).ok_or(Failure::Missing)?;
        Self::at(program, search_path, data, access)
    }

    fn at(
        program: PathBuf,
        search_path: Vec<PathBuf>,
        data: &Path,
        access: Access,
    ) -> Result<Self, Failure> {
        let home = data.join("codex").join(match access {
            Access::Subscription => "subscription",
            Access::Api => "api",
        });
        fs::create_dir_all(home.join("work"))?;
        keep_file(&home.join("config.toml"), CONFIG)?;
        keep_file(&home.join(format!("{WEB_PROFILE}.config.toml")), WEB_CONFIG)?;
        Ok(Self {
            program,
            search_path,
            home,
        })
    }

    pub async fn account(&self) -> Result<Account, Failure> {
        let status = self.command(&["login", "status"])?.output().await?.status;
        Ok(if status.success() {
            Account::SignedIn
        } else {
            Account::SignedOut
        })
    }

    /// Saves the API `key`, or lets the user sign in to ChatGPT in the browser.
    pub async fn sign_in(&self, key: Option<String>) -> Result<(), Failure> {
        match key {
            Some(key) => self.run(&["login", "--with-api-key"], &key).await,
            None => self.run(&["login"], "").await,
        }
    }

    pub async fn sign_out(&self) -> Result<(), Failure> {
        self.run(&["logout"], "").await
    }

    /**
     * Asks one question. Dropping the returned future stops Codex, and so does
     * any attempt to do more than read and search.
     */
    pub async fn ask(&self, request: &Request, name: &str) -> Result<Answer, Failure> {
        if self.account().await? != Account::SignedIn {
            return Err(Failure::SignedOut);
        }
        let schema = self.home.join(format!("answer-{name}.json"));
        fs::write(&schema, request.schema.to_string())?;
        let mut command = self.command(&["exec", "--json", "--ephemeral", "--ignore-rules"])?;
        command
            .args(["--skip-git-repo-check", "--output-schema"])
            .arg(&schema)
            .stderr(Stdio::null());
        if request.web {
            command.args(["--profile", WEB_PROFILE]);
        }
        command.arg("-");
        let mut child = command.spawn()?;
        feed(&mut child, &request.prompt).await?;
        let mut answer = Answer::default();
        if let Some(output) = child.stdout.take() {
            let mut lines = BufReader::new(output).lines();
            while let Some(line) = lines.next_line().await? {
                answer.hear(&line)?;
            }
        }
        answer.finish()
    }

    async fn run(&self, arguments: &[&str], input: &str) -> Result<(), Failure> {
        let mut child = self.command(arguments)?.spawn()?;
        feed(&mut child, input).await?;
        let output = child.wait_with_output().await?;
        if output.status.success() {
            return Ok(());
        }
        let error = String::from_utf8_lossy(&output.stderr);
        Err(Failure::Other(error.trim().to_owned()))
    }

    fn command(&self, arguments: &[&str]) -> Result<Command, Failure> {
        let mut command = Command::new(&self.program);
        command
            .args(arguments)
            .current_dir(self.home.join("work"))
            .env("CODEX_HOME", &self.home)
            .env("PATH", env::join_paths(&self.search_path)?)
            // A key from the environment would bypass the access the user chose.
            .env_remove("CODEX_API_KEY")
            .env_remove("OPENAI_API_KEY")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        #[cfg(windows)]
        command.creation_flags(CREATE_NO_WINDOW);
        Ok(command)
    }
}

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/**
 * Passes `input` to Codex and closes the pipe. Codex may quit before it has read
 * everything. That is no failure here, as its output or exit status tells why.
 */
async fn feed(codex: &mut Child, input: &str) -> io::Result<()> {
    let Some(mut pipe) = codex.stdin.take() else {
        return Ok(());
    };
    match pipe.write_all(input.as_bytes()).await {
        Err(error) if error.kind() == io::ErrorKind::BrokenPipe => Ok(()),
        result => result,
    }
}

/// Leaves a file that is up to date alone, as another window may be reading it.
fn keep_file(path: &Path, content: &str) -> io::Result<()> {
    if fs::read_to_string(path).is_ok_and(|current| current == content) {
        return Ok(());
    }
    fs::write(path, content)
}

fn search_path(user: &Path) -> Vec<PathBuf> {
    let inherited = env::var_os("PATH").unwrap_or_default();
    env::split_paths(&inherited)
        .chain(PROGRAM_FOLDERS.map(PathBuf::from))
        .chain([user.join(".local/bin")])
        .collect()
}

fn find_program(folders: &[PathBuf]) -> Option<PathBuf> {
    folders
        .iter()
        .flat_map(|folder| PROGRAM_NAMES.map(|name| folder.join(name)))
        .find(|program| program.is_file())
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use tempfile::{tempdir, TempDir};

    /**
     * Stands in for Codex: `script` runs for every `codex exec`. The shell reads
     * it from a file named like the command, as a program that was just written
     * is "busy" while another test starts a process.
     */
    fn codex_running(script: &str) -> (TempDir, Codex) {
        let folder = tempdir().unwrap();
        let codex = Codex::at(
            "/bin/sh".into(),
            vec!["/bin".into(), "/usr/bin".into()],
            folder.path(),
            Access::Api,
        )
        .unwrap();
        let commands = codex.home.join("work");
        fs::write(commands.join("login"), "exit 0").unwrap();
        fs::write(commands.join("exec"), script).unwrap();
        (folder, codex)
    }

    /// More than any pipe holds, so writing it notices when Codex quits.
    const LONG_INPUT_BYTES: usize = 1024 * 1024;

    fn ask(codex: &Codex, web: bool) -> Result<Answer, Failure> {
        ask_about(codex, "Prüfe das", web)
    }

    fn ask_about(codex: &Codex, prompt: &str, web: bool) -> Result<Answer, Failure> {
        let request = Request {
            prompt: prompt.into(),
            schema: serde_json::json!({}),
            web,
        };
        tauri::async_runtime::block_on(codex.ask(&request, "main"))
    }

    #[test]
    fn asks_in_its_own_folder_and_passes_the_prompt_as_input() {
        let (folder, codex) = codex_running(
            r#"printf '{"type":"item.completed","item":{"type":"agent_message","text":"%s|%s"}}' "$(cat)" "$CODEX_HOME""#,
        );
        let home = folder.path().join("codex/api");
        let answer = ask(&codex, false).unwrap();
        assert_eq!(answer.text, format!("Prüfe das|{}", home.display()));
        assert_eq!(
            fs::read_to_string(home.join("config.toml")).unwrap(),
            CONFIG
        );
    }

    #[test]
    fn searches_the_web_only_when_asked_to() {
        let (folder, codex) = codex_running(
            r#"case "$*" in *"--profile web"*) web=yes;; *) web=no;; esac
            printf '{"type":"item.completed","item":{"type":"agent_message","text":"%s"}}' "$web""#,
        );
        assert_eq!(ask(&codex, true).unwrap().text, "yes");
        assert_eq!(ask(&codex, false).unwrap().text, "no");
        assert_eq!(
            fs::read_to_string(folder.path().join("codex/api/web.config.toml")).unwrap(),
            WEB_CONFIG
        );
    }

    #[test]
    fn tells_why_codex_quit_before_reading_its_input() {
        let (_folder, codex) = codex_running(
            r#"echo '{"type":"turn.failed","error":{"message":"usage limit"}}'
            echo 'broken settings' >&2
            exit 1"#,
        );
        let input = "a".repeat(LONG_INPUT_BYTES);
        assert_eq!(
            ask_about(&codex, &input, false),
            Err(Failure::Other("usage limit".into()))
        );
        assert_eq!(
            tauri::async_runtime::block_on(codex.run(&["exec"], &input)),
            Err(Failure::Other("broken settings".into()))
        );
    }

    #[test]
    fn does_not_wait_for_codex_after_a_forbidden_step() {
        let (_folder, codex) = codex_running(
            r#"echo '{"type":"item.started","item":{"type":"command_execution"}}'; sleep 30"#,
        );
        let start = std::time::Instant::now();
        assert!(matches!(ask(&codex, false), Err(Failure::Other(_))));
        assert!(start.elapsed().as_secs() < 10);
    }
}
