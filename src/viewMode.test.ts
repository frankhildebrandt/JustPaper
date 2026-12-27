// @vitest-environment happy-dom
import { expect, it, onTestFinished } from "vitest";
import { mountEditor } from "./markdown/editor.testkit";
import { bindViewMode } from "./viewMode";

it("centers prose in typewriter mode but keeps code and reading in the normal layout", () => {
  const { editor, parent } = mountEditor();
  const view = bindViewMode(parent, editor);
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
