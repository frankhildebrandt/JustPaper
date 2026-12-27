import { EditorState } from "@codemirror/state";
import { expect, it } from "vitest";
import { caretMoveSpec } from "./caretMove";
import { goalColumnField } from "./goalColumn";

it("carries the target column across a short line until an edit or horizontal move", () => {
  const start = EditorState.create({
    doc: "abc\n\nlonger line",
    extensions: [goalColumnField],
  });
  const blank = start.update(caretMoveSpec(4, 120)).state;
  const next = blank.update(
    caretMoveSpec(8, blank.field(goalColumnField)),
  ).state;
  expect(next.field(goalColumnField)).toBe(120);
  expect(
    next.update(caretMoveSpec(9)).state.field(goalColumnField),
  ).toBeUndefined();
  expect(
    next
      .update({ changes: { from: 8, insert: "x" } })
      .state.field(goalColumnField),
  ).toBeUndefined();
});
