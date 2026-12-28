// @vitest-environment happy-dom
import { expect, it, onTestFinished } from "vitest";
import { mountEditor } from "./markdown/editor.testkit";
import { bindViewMode } from "./viewMode";

it("centers prose in typewriter mode but keeps code and reading in the normal layout", () => {
  const { editor, parent } = mountEditor();
  const view = bindViewMode(parent, editor, () => undefined);
  onTestFinished(view.disconnect);
  const centered = () => parent.classList.contains("is-typewriter");
  expect(centered()).toBe(false);
  view.setViewMode("typewriter");
  expect(centered()).toBe(true);
  editor.setPath("/p/config.lua");
  expect(centered()).toBe(false);
  editor.setPath("/p/note.md");
  expect(centered()).toBe(true);
  editor.setReading(true);
  expect(centered()).toBe(false);
});

it("reports every change of the layout once it is in place, in both directions", () => {
  const { editor, parent } = mountEditor();
  const seen: boolean[] = [];
  const view = bindViewMode(parent, editor, () => seen.push(parent.classList.contains("is-typewriter")));
  onTestFinished(view.disconnect);
  view.setViewMode("typewriter");
  view.setViewMode("typewriter");
  view.setViewMode("normal");
  view.setViewMode("typewriter");
  editor.setReading(true);
  editor.setReading(false);
  expect(seen).toEqual([true, false, true, false, true]);
});
