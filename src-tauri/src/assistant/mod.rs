mod answer;
mod codex;
mod documents;
mod failure;
pub mod instructions;
mod model;
pub mod style;

use std::{collections::HashMap, future::Future, sync::Mutex, time::Duration};

use tauri::{AppHandle, Manager, Runtime, State, WebviewWindow, Window, WindowEvent};
use tokio::{sync::oneshot, time};

use answer::Answer;
use codex::{Access, Account, Codex, Request};
use failure::Failure;
use model::{Choice, Model};

const TIME_LIMIT: Duration = Duration::from_secs(600);
/// Codex may refresh its list online, but nobody waits for that.
const MODELS_TIME_LIMIT: Duration = Duration::from_secs(20);

/// The running request of each window. Dropping a sender cancels its request.
#[derive(Default)]
pub struct Requests(Mutex<HashMap<String, oneshot::Sender<()>>>);

impl Requests {
    /**
     * Waits for `work` until it is cancelled, takes too long, or the same
     * window asks for something else.
     */
    async fn run<T>(
        &self,
        window: &str,
        work: impl Future<Output = Result<T, Failure>>,
    ) -> Result<T, Failure> {
        let (sender, cancelled) = oneshot::channel();
        self.0.lock().unwrap().insert(window.to_owned(), sender);
        tokio::select! {
            result = work => result,
            _ = cancelled => Err(Failure::Cancelled),
            () = time::sleep(TIME_LIMIT) => Err(Failure::TimedOut),
        }
    }

    fn cancel(&self, window: &str) {
        self.0.lock().unwrap().remove(window);
    }
}

/// Ends the request of a window that is gone, as nobody waits for its answer.
pub fn cancel_closed<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    if let WindowEvent::Destroyed = event {
        window.state::<Requests>().cancel(window.label());
    }
}

#[tauri::command]
pub async fn assistant_ask(
    window: WebviewWindow,
    requests: State<'_, Requests>,
    access: Access,
    choice: Choice,
    request: Request,
) -> Result<Answer, Failure> {
    let codex = codex(window.app_handle(), access)?;
    let name = window.label();
    requests.run(name, codex.ask(&request, &choice, name)).await
}

#[tauri::command]
pub fn assistant_cancel(window: WebviewWindow, requests: State<'_, Requests>) {
    requests.cancel(window.label());
}

#[tauri::command]
pub async fn assistant_account(app: AppHandle, access: Access) -> Result<Account, Failure> {
    match codex(&app, access) {
        Ok(codex) => codex.account().await,
        Err(Failure::Missing) => Ok(Account::Missing),
        Err(failure) => Err(failure),
    }
}

/// The models to choose from. Only the settings ask for them.
#[tauri::command]
pub async fn assistant_models(app: AppHandle, access: Access) -> Result<Vec<Model>, Failure> {
    let codex = codex(&app, access)?;
    time::timeout(MODELS_TIME_LIMIT, codex.models(access)).await?
}

#[tauri::command]
pub async fn assistant_sign_in(
    window: WebviewWindow,
    requests: State<'_, Requests>,
    access: Access,
    key: Option<String>,
) -> Result<(), Failure> {
    let codex = codex(window.app_handle(), access)?;
    requests.run(window.label(), codex.sign_in(key)).await
}

#[tauri::command]
pub async fn assistant_sign_out(app: AppHandle, access: Access) -> Result<(), Failure> {
    codex(&app, access)?.sign_out().await
}

fn codex(app: &AppHandle, access: Access) -> Result<Codex, Failure> {
    let folders = app.path();
    Codex::new(&folders.app_local_data_dir()?, &folders.home_dir()?, access)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::future::{pending, ready};

    #[test]
    fn a_window_has_one_request_at_a_time_and_can_cancel_it() {
        tauri::async_runtime::block_on(async {
            let requests = Requests::default();
            let (first, second) = tokio::join!(
                requests.run("main", pending::<Result<(), _>>()),
                requests.run("main", async { Ok(()) }),
            );
            assert_eq!((first, second), (Err(Failure::Cancelled), Ok(())));

            let (cancelled, other, ()) = tokio::join!(
                requests.run("main", pending::<Result<(), _>>()),
                requests.run("paper-1", async {
                    tokio::task::yield_now().await;
                    Ok(())
                }),
                async { requests.cancel("main") },
            );
            assert_eq!((cancelled, other), (Err(Failure::Cancelled), Ok(())));
            assert_eq!(requests.run("main", ready(Ok(1))).await, Ok(1));
        });
    }

    #[test]
    fn a_closed_window_ends_its_own_request_only() {
        let app = tauri::test::mock_app();
        app.manage(Requests::default());
        let webview = tauri::WebviewWindowBuilder::new(&app, "paper-1", Default::default())
            .build()
            .unwrap();
        let window = webview.as_ref().window();
        let requests = app.state::<Requests>();
        tauri::async_runtime::block_on(async {
            let (closed, other, ()) = tokio::join!(
                time::timeout(
                    Duration::from_secs(1),
                    requests.run("paper-1", pending::<Result<(), _>>())
                ),
                requests.run("main", async {
                    tokio::task::yield_now().await;
                    Ok(())
                }),
                async { cancel_closed(&window, &WindowEvent::Destroyed) },
            );
            assert_eq!(closed.expect("still running"), Err(Failure::Cancelled));
            assert_eq!(other, Ok(()));
        });
    }
}
