use std::{
    env, fs, io,
    path::{Path, PathBuf},
    process::Stdio,
};

use serde::{Deserialize, Serialize};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStderr, ChildStdout, Command},
};

use super::{
    answer::{failure_of, Answer},
    failure::Failure,
    model::{read_models, Choice, Effort, Model},
};

/// Settings go into files because older versions of Codex lack the matching flags.
const CONFIG: &str = include_str!("codex.toml");

const WEB_SEARCH: &str = "web_search = \"live\"\n";
/// Checking facts and finding sources takes more thought than codex.toml allows.
const WEB_EFFORT: Effort = Effort::Medium;

/// How much of what Codex complained about last is shown to the user.
const MAX_COMPLAINT_BYTES: usize = 500;

/// Apps started from the Finder do not see the search path of the terminal.
const PROGRAM_FOLDERS: [&str; 2] = ["/opt/homebrew/bin", "/usr/local/bin"];

#[cfg(windows)]
const PROGRAM_NAMES: [&str; 2] = ["codex.exe", "codex.cmd"];
#[cfg(not(windows))]
const PROGRAM_NAMES: [&str; 1] = ["codex"];

/// Who pays for the answers.
#[derive(Clone, Copy, Deserialize, PartialEq)]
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
            Some(key) => self.run(&["login", "--with-api-key"], &key).await?,
            None => self.run(&["login"], "").await?,
        };
        Ok(())
    }

    pub async fn sign_out(&self) -> Result<(), Failure> {
        self.run(&["logout"], "").await?;
        Ok(())
    }

    /// The models that Codex offers for `access`. Older versions cannot tell.
    pub async fn models(&self, access: Access) -> Result<Vec<Model>, Failure> {
        read_models(&self.run(&["debug", "models"], "").await?, access)
    }

    /**
     * Asks one question. All pipes are served at once, as Codex may talk before
     * it has read everything. Dropping the returned future stops Codex, and so
     * does any attempt to do more than read and search.
     */
    pub async fn ask(
        &self,
        request: &Request,
        choice: &Choice,
        name: &str,
    ) -> Result<Answer, Failure> {
        if self.account().await? != Account::SignedIn {
            return Err(Failure::SignedOut);
        }
        let schema = self.home.join(format!("answer-{name}.json"));
        fs::write(&schema, request.schema.to_string())?;
        let mut command = self.command(&["exec", "--json", "--ephemeral", "--ignore-rules"])?;
        command
            .args(["--skip-git-repo-check", "--output-schema"])
            .arg(&schema);
        if let Some(model) = choice.model() {
            command.args(["--model", model]);
        }
        if let Some(profile) = self.keep_profile(request.web, choice.effort)? {
            command.args(["--profile", &profile]);
        }
        command.arg("-");
        let mut child = command.spawn()?;
        let (output, errors) = (child.stdout.take(), child.stderr.take());
        let (answer, complaint, ()) = tokio::try_join!(
            listen(output),
            last_complaint(errors),
            feed(&mut child, &request.prompt)
        )?;
        let status = child.wait().await?;
        if !status.success() {
            return Err(failure_of(format!(
                "Codex brach ab ({status}). {complaint}"
            )));
        }
        answer.finish(&complaint)
    }

    /**
     * Returns the profile that lays the web search and the chosen `effort` over
     * codex.toml, or none if that says it all. Older versions of Codex have no
     * flag for the effort. Each combination has a file of its own, as another
     * window may be reading one.
     */
    fn keep_profile(&self, web: bool, effort: Option<Effort>) -> io::Result<Option<String>> {
        let (name, search) = match (web, effort) {
            (false, None) => return Ok(None),
            (false, Some(effort)) => (effort.name().to_owned(), ""),
            (true, None) => ("web".to_owned(), WEB_SEARCH),
            (true, Some(effort)) => (format!("web-{}", effort.name()), WEB_SEARCH),
        };
        let level = effort.unwrap_or(WEB_EFFORT).name();
        let config = format!("model_reasoning_effort = \"{level}\"\n{search}");
        keep_file(&self.home.join(format!("{name}.config.toml")), &config)?;
        Ok(Some(name))
    }

    /// Runs one command and returns what it prints, or why it failed.
    async fn run(&self, arguments: &[&str], input: &str) -> Result<Vec<u8>, Failure> {
        let mut child = self.command(arguments)?.spawn()?;
        feed(&mut child, input).await?;
        let output = child.wait_with_output().await?;
        if output.status.success() {
            return Ok(output.stdout);
        }
        let error = String::from_utf8_lossy(&output.stderr);
        Err(Failure::Other(error.trim().to_owned()))
    }

    /**
     * Prepares a command of Codex in its own folder. A key from the environment
     * stays out of it, as it would bypass the access the user chose.
     */
    fn command(&self, arguments: &[&str]) -> Result<Command, Failure> {
        let mut command = Command::new(&self.program);
        command
            .args(arguments)
            .current_dir(self.home.join("work"))
            .env("CODEX_HOME", &self.home)
            .env("PATH", env::join_paths(&self.search_path)?)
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
async fn feed(codex: &mut Child, input: &str) -> Result<(), Failure> {
    let Some(mut pipe) = codex.stdin.take() else {
        return Ok(());
    };
    match pipe.write_all(input.as_bytes()).await {
        Err(error) if error.kind() == io::ErrorKind::BrokenPipe => Ok(()),
        result => Ok(result?),
    }
}

/**
 * Reads the events of `codex exec --json` until Codex closes the pipe. A failed
 * turn or a forbidden step ends the request at once.
 */
async fn listen(output: Option<ChildStdout>) -> Result<Answer, Failure> {
    let mut answer = Answer::default();
    if let Some(output) = output {
        let mut lines = BufReader::new(output).lines();
        while let Some(line) = lines.next_line().await? {
            answer.hear(&line)?;
        }
    }
    Ok(answer)
}

/// Reads everything Codex writes to stderr and keeps only the end, which tells why it quit.
async fn last_complaint(errors: Option<ChildStderr>) -> Result<String, Failure> {
    let mut kept = Vec::new();
    if let Some(mut errors) = errors {
        while errors.read_buf(&mut kept).await? > 0 {
            kept.drain(..kept.len().saturating_sub(MAX_COMPLAINT_BYTES));
        }
    }
    Ok(String::from_utf8_lossy(&kept).trim().to_owned())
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
    use std::time::Duration;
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
        ask_with(codex, prompt, web, &Choice::default())
    }

    fn ask_with(
        codex: &Codex,
        prompt: &str,
        web: bool,
        choice: &Choice,
    ) -> Result<Answer, Failure> {
        let request = Request {
            prompt: prompt.into(),
            schema: serde_json::json!({}),
            web,
        };
        tauri::async_runtime::block_on(codex.ask(&request, choice, "main"))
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

    /// Answers with the arguments that depend on the request, and the profile.
    const TELL_CHOICE: &str = r#"shift 6; profile= last=
        for word; do [ "$last" = --profile ] && profile=$(tr '\n"' ';_' <"$CODEX_HOME/$word.config.toml"); last=$word; done
        printf '{"type":"item.completed","item":{"type":"agent_message","text":"%s|%s"}}' "$*" "$profile""#;

    #[test]
    fn leaves_the_model_to_codex_and_thinks_longer_when_it_searches_the_web() {
        let (_folder, codex) = codex_running(TELL_CHOICE);
        assert_eq!(ask(&codex, false).unwrap().text, "-|");
        assert_eq!(
            ask(&codex, true).unwrap().text,
            "--profile web -|model_reasoning_effort = _medium_;web_search = _live_;"
        );
    }

    #[test]
    fn passes_the_chosen_model_and_effort_with_and_without_web_search() {
        let (_folder, codex) = codex_running(TELL_CHOICE);
        let choice = Choice {
            model: Some("gpt-6.3-astra".into()),
            effort: Some(Effort::High),
        };
        assert_eq!(
            ask_with(&codex, "", false, &choice).unwrap().text,
            "--model gpt-6.3-astra --profile high -|model_reasoning_effort = _high_;"
        );
        assert_eq!(
            ask_with(&codex, "", true, &choice).unwrap().text,
            "--model gpt-6.3-astra --profile web-high -|model_reasoning_effort = _high_;web_search = _live_;"
        );
    }

    #[test]
    fn leaves_the_model_to_codex_when_its_name_is_none() {
        let (_folder, codex) = codex_running(TELL_CHOICE);
        for name in ["--oss", "gpt 6", "gpt\"6"] {
            let choice = Choice {
                model: Some(name.into()),
                effort: None,
            };
            assert_eq!(ask_with(&codex, "", false, &choice).unwrap().text, "-|");
        }
    }

    #[test]
    fn asks_codex_for_its_models_unless_it_is_too_old() {
        let (_folder, codex) = codex_running("");
        let models = || tauri::async_runtime::block_on(codex.models(Access::Api));
        let command = codex.home.join("work/debug");
        fs::write(&command, "echo 'unrecognized subcommand' >&2; exit 2").unwrap();
        assert!(models().is_err());
        fs::write(
            &command,
            r#"[ "$1" = models ] && echo '{"models":[{"slug":"gpt-6","visibility":"list","supported_in_api":true,"supported_reasoning_levels":[]}]}'"#,
        )
        .unwrap();
        assert_eq!(models().unwrap().len(), 1);
    }

    #[test]
    fn takes_no_models_from_a_codex_that_failed() {
        let (_folder, codex) = codex_running("");
        fs::write(
            codex.home.join("work/debug"),
            r#"echo '{"models":[{"slug":"gpt-6","visibility":"list","supported_in_api":true,"supported_reasoning_levels":[]}]}'
            echo 'no network' >&2; exit 1"#,
        )
        .unwrap();
        assert_eq!(
            tauri::async_runtime::block_on(codex.models(Access::Api)),
            Err(Failure::Other("no network".into()))
        );
    }

    #[test]
    fn recognizes_a_rejected_model_that_codex_names_only_when_it_quits() {
        for status in [0, 1] {
            let (_folder, codex) = codex_running(&format!(
                "echo 'ERROR: The model gpt-6 does not exist or you do not have access to it.' >&2; exit {status}"
            ));
            assert_eq!(ask(&codex, false), Err(Failure::Model));
        }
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
    fn names_the_reason_when_codex_quits_without_an_answer() {
        let (_folder, codex) = codex_running(
            r#"head -c 5000 /dev/zero | tr '\0' x >&2; echo 'unknown option' >&2; exit 3"#,
        );
        let Err(Failure::Other(message)) = ask(&codex, false) else {
            panic!("no failure");
        };
        assert!(message.contains("3). x"), "{message}");
        assert!(message.ends_with("unknown option"), "{message}");
        assert!(message.len() < 2 * MAX_COMPLAINT_BYTES);
    }

    #[test]
    fn takes_no_progress_report_for_an_answer_when_codex_breaks_off() {
        let (_folder, codex) = codex_running(
            r#"echo '{"type":"item.completed","item":{"type":"agent_message","text":"Ich suche."}}'
            echo 'connection lost' >&2; exit 1"#,
        );
        let Err(Failure::Other(message)) = ask(&codex, false) else {
            panic!("no failure");
        };
        assert!(message.ends_with("connection lost"), "{message}");
    }

    #[test]
    fn passes_on_a_complaint_when_codex_ends_without_an_answer() {
        let (_folder, codex) = codex_running("echo 'model not found' >&2");
        let Err(Failure::Other(message)) = ask(&codex, false) else {
            panic!("no failure");
        };
        assert!(message.ends_with("model not found"), "{message}");
    }

    #[test]
    fn listens_while_it_passes_a_long_prompt() {
        let (_folder, codex) = codex_running(
            r#"head -c 1000000 /dev/zero | tr '\0' x | tee /dev/stderr; echo
            cat >/dev/null
            echo '{"type":"item.completed","item":{"type":"agent_message","text":"done"}}'"#,
        );
        let request = Request {
            prompt: "a".repeat(LONG_INPUT_BYTES),
            schema: serde_json::json!({}),
            web: false,
        };
        let answer = tauri::async_runtime::block_on(async {
            tokio::time::timeout(
                Duration::from_secs(10),
                codex.ask(&request, &Choice::default(), "main"),
            )
            .await
        });
        assert_eq!(answer.expect("both sides wait").unwrap().text, "done");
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
