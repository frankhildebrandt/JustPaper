import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/400-italic.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource/courier-prime/700-italic.css";
import "./paper.css";
import "./markdown.css";
import "./writing.css";
import "./rhymeColors.css";
import "./chrome.css";
import "./palette.css";
import "./search.css";
import "./startHint.css";
import "./statusBar.css";
import "./settingsPage.css";
import "./textPanel.css";
import "./wordPanel.css";
import "./assistant.css";
import { startApp } from "./app";
import { createAppWindows } from "./windows/appWindows";

window.addEventListener("DOMContentLoaded", async () => {
  const appWindows = createAppWindows();
  startApp(appWindows, await appWindows.takeOpening().catch(() => null));
});
