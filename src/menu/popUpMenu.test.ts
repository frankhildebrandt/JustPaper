import { expect, it, vi } from "vitest";
import { popUpMenu } from "./popUpMenu";
import { separator } from "./spec";

const native = vi.hoisted(() => ({ create: vi.fn(), popup: vi.fn(), close: vi.fn() }));

vi.mock("@tauri-apps/api/menu", () => ({ Menu: { new: native.create } }));

it("keeps ids out of the native items and frees a menu when the next one opens", async () => {
  native.create.mockResolvedValue({ popup: native.popup, close: native.close });
  const run = vi.fn();
  const entries = [{ kind: "action", id: "learn", text: "Lernen", run } as const, separator];
  await popUpMenu(entries, { x: 3, y: 4 });
  expect(native.create).toHaveBeenCalledWith({
    items: [{ text: "Lernen", enabled: undefined, action: run }, { item: "Separator" }],
  });
  expect(native.popup.mock.calls[0][0]).toMatchObject({ x: 3, y: 4 });
  expect(native.close).not.toHaveBeenCalled();
  await popUpMenu(entries, { x: 3, y: 4 });
  expect(native.close).toHaveBeenCalledTimes(1);
});
