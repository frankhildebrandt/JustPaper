import type { Block } from "../ast";
import { shiftBlocks } from "./shiftBlocks";

/** Name, start and end of a top-level syntax node. */
export type RegionSpan = { name: string; from: number; to: number };

/**
 * The blocks of one top-level syntax node. `fresh` regions were mapped for
 * this document version; reused ones carry earlier blocks and shift them
 * only when someone reads them.
 */
export class BlockRegion implements RegionSpan {
  constructor(
    readonly name: string,
    readonly from: number,
    readonly to: number,
    readonly fresh: boolean,
    private base: Block[],
    private delta = 0,
  ) {}

  /** The region's blocks at their positions in this document version. */
  get blocks(): Block[] {
    if (this.delta !== 0) {
      this.base = shiftBlocks(this.base, this.delta);
      this.delta = 0;
    }
    return this.base;
  }

  /** The same blocks, unchanged, now spanning `[from, to)` of a later version. */
  movedTo(from: number, to: number): BlockRegion {
    return new BlockRegion(
      this.name,
      from,
      to,
      false,
      this.base,
      this.delta + from - this.from,
    );
  }
}
