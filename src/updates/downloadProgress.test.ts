import { describe, expect, it } from "vitest";
import { trackDownload } from "./downloadProgress";

describe("trackDownload", () => {
  it("accumulates chunks against the announced length", () => {
    const seen: (number | null)[] = [];
    const track = trackDownload((fraction) => seen.push(fraction));
    track({ event: "Started", data: { contentLength: 200 } });
    track({ event: "Progress", data: { chunkLength: 50 } });
    track({ event: "Progress", data: { chunkLength: 100 } });
    track({ event: "Finished" });
    expect(seen).toEqual([0, 0.25, 0.75, 1]);
  });

  it("reports null while the length is unknown", () => {
    const seen: (number | null)[] = [];
    const track = trackDownload((fraction) => seen.push(fraction));
    track({ event: "Started", data: {} });
    track({ event: "Progress", data: { chunkLength: 50 } });
    track({ event: "Finished" });
    expect(seen).toEqual([null, 1]);
  });

  it("reports only whole-percent steps, so chunks do not flood listeners", () => {
    const seen: (number | null)[] = [];
    const track = trackDownload((fraction) => seen.push(fraction));
    track({ event: "Started", data: { contentLength: 1000 } });
    track({ event: "Progress", data: { chunkLength: 3 } });
    track({ event: "Progress", data: { chunkLength: 3 } });
    track({ event: "Progress", data: { chunkLength: 4 } });
    expect(seen).toEqual([0, 0.01]);
  });
});
