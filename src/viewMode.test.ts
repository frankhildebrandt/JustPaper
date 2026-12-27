import { expect, it } from "vitest";
import { filenameFlowTopPx } from "./filenameLayout";
import { verticalPaddingPx } from "./viewMode";

it("reserves room for a wrapped filename in normal view and centers the text in typewriter mode", () => {
  const height = 800;
  const line = 16;
  const filename = 40;
  const normal = verticalPaddingPx("normal", height, line, filename);
  expect(
    filenameFlowTopPx({
      paddingTopPx: normal.top,
      scrollTopPx: 0,
      filenameHeightPx: filename,
      gapPx: line / 2,
    }),
  ).toBeGreaterThanOrEqual(0);
  const centered = verticalPaddingPx("typewriter", height, line, filename);
  expect(centered.top + line / 2).toBe(height / 2);
  expect(centered.bottom).toBe(centered.top);
});
