// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from "vitest";
import { bindTextPanel } from "../textPanel";
import { bindAssistantPanel } from "./panel";

afterEach(() => document.body.replaceChildren());

test("walks through the buttons with the arrow keys and stops at the ends", () => {
  const root = document.createElement("section");
  root.hidden = true;
  document.body.append(root);
  const onPick = vi.fn();
  const onReject = vi.fn();
  const press = (key: string): void => {
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  };
  const suggestions = ["Eins", "Zwei"].map((text) => ({ text, reason: "" }));
  bindAssistantPanel(bindTextPanel(root, vi.fn())).showSuggestions({ note: "", suggestions }, onPick, onReject);

  press("ArrowUp");
  press("ArrowDown");
  (document.activeElement as HTMLElement).click();
  expect(onPick).toHaveBeenCalledExactlyOnceWith(1);

  press("ArrowDown");
  press("ArrowDown");
  (document.activeElement as HTMLElement).click();
  expect(onReject).toHaveBeenCalledOnce();
});
