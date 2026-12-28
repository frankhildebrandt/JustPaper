// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { bindStartHint } from "./startHint";

const LONG_PATH = "/texts/a-name-that-fits-on-no-line.md";

function mount() {
  const root = document.createElement("div");
  const editor = document.createElement("textarea");
  document.body.append(editor, root);
  const open = vi.fn();
  const refresh = bindStartHint(root, {
    isBlank: () => true,
    recents: () => [LONG_PATH],
    openRecent: open,
    commands: [{ text: "Datei öffnen", shortcut: "⌘O", run: open }],
    focusText: () => editor.focus(),
  });
  refresh();
  const buttons = () => [...root.querySelectorAll("button")];
  return { editor, open, refresh, buttons };
}

afterEach(() => document.body.replaceChildren());

it("leaves the focus in the text when one of its buttons is clicked", () => {
  const { open, buttons } = mount();
  for (const button of buttons()) {
    expect(button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }))).toBe(false);
    button.click();
  }
  expect(open).toHaveBeenCalledTimes(2);
});

it("hands the focus to the text when the focused button is drawn anew", () => {
  const { editor, refresh, buttons } = mount();
  buttons()[0].focus();
  refresh();
  expect(document.activeElement).toBe(editor);
  editor.blur();
  refresh();
  expect(document.activeElement).not.toBe(editor);
});

it("tells the whole path of a recent file whose name may be cut off", () => {
  const { buttons } = mount();
  expect(buttons().map(({ title }) => title)).toEqual(["", LONG_PATH]);
});
