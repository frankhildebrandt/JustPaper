import { expect, it } from "vitest";
import { describeUpdateStatus } from "./updateStatus";

it("promises to install a ready update on quitting only when that will happen", () => {
  const ready = { kind: "ready", version: "0.4.0" } as const;
  expect(describeUpdateStatus(ready, true)).toContain("beim Beenden");
  expect(describeUpdateStatus(ready, false)).not.toContain("beim Beenden");
});
