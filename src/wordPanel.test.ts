// @vitest-environment happy-dom
import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import { bindTextPanel } from "./textPanel";
import { createWordPanel, type WordResults } from "./wordPanel";

afterEach(() => document.body.replaceChildren());

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const found = (query: string): WordResults => ({
  note: "",
  groups: [
    { title: "Erste", words: [`${query}1`, `${query}2`].map((text) => ({ text })) },
    { title: "Zweite", words: [{ text: `${query}3` }] },
  ],
});

function mount(load: (query: string) => Promise<WordResults> = async (query) => found(query)) {
  const root = document.createElement("section");
  root.hidden = true;
  document.body.append(root);
  const [onClose, onPick, onLeave] = [vi.fn(), vi.fn(), vi.fn()];
  const textPanel = bindTextPanel(root, onClose);
  const panel = createWordPanel(textPanel, "Wörter");
  const open = () => panel.open({ title: "Wörter für", queries: ["a", "b"], load, onPick, onLeave });
  open();
  const input = root.querySelector("input")!;
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event("input"));
  };
  const press = (key: string) =>
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  const words = () => [...root.querySelectorAll(".word-panel-word")].map(({ textContent }) => textContent);
  return { root, textPanel, open, input, type, press, words, onClose, onPick, onLeave };
}

it("starts in the field with the first word and lists the groups", async () => {
  const { root, input, words } = mount();
  await settle();
  expect(document.activeElement).toBe(input);
  expect([input.value, input.selectionStart, input.selectionEnd]).toEqual(["a", 0, 1]);
  expect(words()).toEqual(["a1", "a2", "a3"]);
  expect(root.getAttribute("aria-label")).toBe("Wörter");
});

it("looks up another word on offer and goes back to the field", async () => {
  const { root, input, words } = mount();
  const [first, second] = root.querySelectorAll<HTMLElement>(".word-panel-other");
  second.click();
  await settle();
  expect([input.value, words()[0]]).toEqual(["b", "b1"]);
  expect([first, second].map((other) => other.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
  expect(document.activeElement).toBe(input);
});

it("walks from the field through the words and picks one", async () => {
  const { root, press, onPick, onClose, onLeave } = mount();
  await settle();
  press("ArrowDown");
  expect(document.activeElement!.textContent).toBe("a1");
  press("ArrowRight");
  press("ArrowRight");
  press("ArrowLeft");
  (document.activeElement as HTMLElement).click();
  expect(onPick).toHaveBeenCalledExactlyOnceWith("a2");
  expect([root.hidden, onClose.mock.calls.length, onLeave.mock.calls.length]).toEqual([true, 1, 1]);
});

it("leaves the arrow keys to the text in the field until its end", async () => {
  const { input, press } = mount();
  await settle();
  expect(press("ArrowRight")).toBe(true);
  input.setSelectionRange(1, 1);
  expect(press("ArrowRight")).toBe(false);
  expect(document.activeElement).not.toBe(input);
});

it("waits for the result of the last word before Enter picks", async () => {
  const waiting = new Map<string, () => void>();
  const { type, press, words, onPick } = mount(
    (query) => new Promise((resolve) => waiting.set(query, () => resolve(found(query)))),
  );
  type("neu");
  press("Enter");
  waiting.get("neu")!();
  waiting.get("a")!();
  await settle();
  expect(onPick).toHaveBeenCalledExactlyOnceWith("neu1");
  expect(words()).not.toContain("a1");
});

it("shows the last answer when the writer comes back to a word", async () => {
  const answers: ((results: WordResults) => void)[] = [];
  const { type, words } = mount(() => new Promise((resolve) => answers.push(resolve)));
  type("b");
  type("a");
  answers[2](found("neu"));
  await settle();
  answers[0](found("alt"));
  await settle();
  expect(words()[0]).toBe("neu1");
});

it("offers no words of the last search while the next one runs, and forgets Enter when the word changes", async () => {
  const waiting = new Map<string, () => void>();
  const { type, press, words, onPick, input } = mount((query) =>
    query === "a" ? Promise.resolve(found(query)) : new Promise((resolve) => waiting.set(query, () => resolve(found(query)))),
  );
  await settle();
  expect(words()).toContain("a1");
  type("alt");
  expect(words()).toEqual([]);
  press("ArrowDown");
  expect(document.activeElement).toBe(input);
  press("Enter");
  type("neu");
  waiting.get("neu")!();
  waiting.get("alt")!();
  await settle();
  expect(onPick).not.toHaveBeenCalled();
  expect(words()).toContain("neu1");
});

it("ties what picking does to the field", () => {
  const { root, input } = mount();
  expect(root.querySelector(`#${input.getAttribute("aria-describedby")}`)!.className).toBe("word-panel-effect");
});

it("says so when nothing is found, and Enter then does nothing", async () => {
  const { root, press, onPick } = mount(async () => ({ groups: [], note: "Nichts" }));
  await settle();
  expect(root.textContent).toContain("Nichts");
  press("Enter");
  await settle();
  expect(onPick).not.toHaveBeenCalled();
  expect(root.hidden).toBe(false);
});

it("closes with Escape, and leaves once when another helper opens", async () => {
  const { root, textPanel, open, press, onLeave, onClose } = mount();
  press("Escape");
  expect([root.hidden, onLeave.mock.calls.length, onClose.mock.calls.length]).toEqual([true, 1, 1]);
  open();
  textPanel.area("Andere", () => {}).show([], []);
  expect([root.hidden, onLeave.mock.calls.length, onClose.mock.calls.length]).toEqual([false, 2, 1]);
});

it("shows the note above the groups, a label at its word, and the title of a quiet group to screen readers", async () => {
  const { root, press, onPick } = mount(async () => ({
    note: "Gesucht unter „Haus“",
    groups: [{ title: "Haus, Bedeutung 1", isQuiet: true, words: [{ text: "Hütte", label: "ugs.", hint: "2 Silben" }] }],
  }));
  await settle();
  const [note, group] = root.querySelector(".word-panel-results")!.children;
  expect([note.textContent, group.getAttribute("aria-label")]).toEqual(["Gesucht unter „Haus“", "Haus, Bedeutung 1"]);
  expect(group.querySelector("h3")).toBeNull();
  const word = group.querySelector<HTMLElement>(".word-panel-word")!;
  expect([word.textContent, word.title]).toEqual(["Hütte ugs.", "2 Silben"]);
  press("Enter");
  await settle();
  expect(onPick).toHaveBeenCalledExactlyOnceWith("Hütte");
});

it("says that the dictionary is loading only when that takes a while, also while the writer types on", async () => {
  vi.useFakeTimers();
  onTestFinished(() => void vi.useRealTimers());
  const waiting = new Map<string, () => void>();
  const { root, type, words } = mount((query) => new Promise((resolve) => waiting.set(query, () => resolve(found(query)))));
  const note = () => root.querySelector(".word-panel-note")?.textContent;
  await vi.advanceTimersByTimeAsync(150);
  expect(note()).toBeUndefined();
  type("ab");
  await vi.advanceTimersByTimeAsync(50);
  expect(note()).toBe("Wörterbuch wird geladen …");
  type("abc");
  expect(note()).toBe("Wörterbuch wird geladen …");
  waiting.get("abc")!();
  await vi.advanceTimersByTimeAsync(300);
  expect([note(), words()[0]]).toEqual([undefined, "abc1"]);
});

it("tells when the dictionary cannot be loaded", async () => {
  const { root } = mount(() => Promise.reject(new Error("broken")));
  await settle();
  expect(root.querySelector(".word-panel-note")!.textContent).toBe("Das Wörterbuch konnte nicht geladen werden.");
});
