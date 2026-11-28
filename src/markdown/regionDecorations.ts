import type { ChangeSet, Range } from "@codemirror/state";
import { Decoration, type DecorationSet } from "@codemirror/view";
import type { SyntaxPass, SyntaxRegion } from "./languageBackend";
import { RevealTrace } from "./syntaxReveal";

/** What a region's current decorations were built from. */
type RegionBuild = {
  from: number;
  to: number;
  /** How far the region moved since it was built. */
  delta: number;
  /** The caret the region was built for, in build-time positions. */
  caret: number;
  trace: RevealTrace;
};

export type RegionDecorations = {
  decorations: DecorationSet;
  /** Ranges the caret skips (hidden marks, prefixes, replacing widgets). */
  atomic: DecorationSet;
  builds: RegionBuild[];
};

/** Turns a region's decoration pass into CodeMirror ranges. */
export type PassRanges = (pass: SyntaxPass) => {
  decorations: Range<Decoration>[];
  atomic: Range<Decoration>[];
};

type Span = { from: number; to: number; closed: boolean };

/**
 * Builds the decorations of every region for the caret at `caret`.
 */
export function buildRegions(
  regions: readonly SyntaxRegion[],
  caret: number,
  toRanges: PassRanges,
): RegionDecorations {
  const built = regions.map((region) => buildRegion(region, caret, toRanges));
  return {
    decorations: Decoration.set(
      built.flatMap((entry) => entry.ranges.decorations),
      true,
    ),
    atomic: Decoration.set(
      built.flatMap((entry) => entry.ranges.atomic),
      true,
    ),
    builds: built.map((entry) => entry.build),
  };
}

/**
 * Brings `previous` up to date for a new document version (`changes`) or
 * caret. Regions that are unchanged and whose caret answers still hold keep
 * their mapped decorations; fresh and caret-affected regions are rebuilt.
 */
export function updateRegions(
  previous: RegionDecorations,
  regions: readonly SyntaxRegion[],
  caret: number,
  changes: ChangeSet | undefined,
  toRanges: PassRanges,
): RegionDecorations {
  const builds = mappedBuilds(previous.builds, changes);
  const kept = regions.map((region) => keptBuild(region, builds, caret, changes));
  if (kept.every((build) => build === undefined)) {
    return buildRegions(regions, caret, toRanges);
  }
  const rebuilt = regions.map((region, index) =>
    kept[index] ? undefined : buildRegion(region, caret, toRanges),
  );
  const spans = [
    ...dirtySpans(regions, rebuilt, changes),
    ...staleSpans(previous.builds, kept, changes),
  ];
  if (spans.length === 0) {
    return {
      decorations: mapSet(previous.decorations, changes),
      atomic: mapSet(previous.atomic, changes),
      builds: kept as RegionBuild[],
    };
  }
  const fresh = rebuilt.filter((entry) => entry !== undefined);
  return {
    decorations: replaceSpans(
      mapSet(previous.decorations, changes),
      spans,
      fresh.flatMap((entry) => entry.ranges.decorations),
    ),
    atomic: replaceSpans(
      mapSet(previous.atomic, changes),
      spans,
      fresh.flatMap((entry) => entry.ranges.atomic),
    ),
    builds: regions.map((_, index) => kept[index] ?? rebuilt[index]!.build),
  };
}

/** Decorates one region for `caret` and records its caret questions. */
function buildRegion(
  region: SyntaxRegion,
  caret: number,
  toRanges: PassRanges,
): { build: RegionBuild; ranges: ReturnType<PassRanges> } {
  const trace = new RevealTrace();
  const ranges = toRanges(region.decorate(caret, trace));
  return {
    build: { from: region.from, to: region.to, delta: 0, caret, trace },
    ranges,
  };
}

/**
 * Previous builds keyed by their start in the new document version.
 */
function mappedBuilds(
  builds: readonly RegionBuild[],
  changes: ChangeSet | undefined,
): Map<number, RegionBuild> {
  const byFrom = new Map<number, RegionBuild>();
  for (const build of builds) {
    const from = changes ? changes.mapPos(build.from) : build.from;
    const moved = from - build.from;
    byFrom.set(from, {
      ...build,
      from,
      to: build.to + moved,
      delta: build.delta + moved,
    });
  }
  return byFrom;
}

/**
 * The earlier build of `region` when its decorations are still valid: the
 * region was not re-parsed and the caret answers its questions as before.
 */
function keptBuild(
  region: SyntaxRegion,
  builds: Map<number, RegionBuild>,
  caret: number,
  changes: ChangeSet | undefined,
): RegionBuild | undefined {
  const build = builds.get(region.from);
  if (!build || build.to !== region.to || (changes && region.fresh)) {
    return undefined;
  }
  return build.trace.agrees(build.caret, caret - build.delta) ? build : undefined;
}

/**
 * Where stale decorations may sit: every rebuilt region including its
 * trailing newline, and every edited range.
 */
function dirtySpans(
  regions: readonly SyntaxRegion[],
  rebuilt: ReadonlyArray<unknown>,
  changes: ChangeSet | undefined,
): Span[] {
  const spans: Span[] = [];
  regions.forEach((region, index) => {
    if (rebuilt[index]) {
      spans.push({ from: region.from, to: region.to + 1, closed: false });
    }
  });
  changes?.iterChangedRanges((_fromA, _toA, fromB, toB) => {
    spans.push({ from: fromB, to: toB, closed: true });
  });
  return spans;
}

/**
 * Where the decorations of earlier builds that are not kept now sit: each
 * such build's extent including its trailing newline, mapped to the new
 * document version.
 */
function staleSpans(
  builds: readonly RegionBuild[],
  kept: ReadonlyArray<RegionBuild | undefined>,
  changes: ChangeSet | undefined,
): Span[] {
  const keptTraces = new Set(kept.map((build) => build?.trace));
  return builds
    .filter((build) => !keptTraces.has(build.trace))
    .map((build) => {
      const end = build.to + 1;
      if (!changes) {
        return { from: build.from, to: end, closed: false };
      }
      return {
        from: changes.mapPos(build.from, -1),
        to: changes.mapPos(Math.min(end, changes.length), 1),
        closed: false,
      };
    });
}

/**
 * Drops every range touching `spans` and adds the rebuilt ones.
 */
function replaceSpans(
  set: DecorationSet,
  spans: readonly Span[],
  add: Range<Decoration>[],
): DecorationSet {
  return set.update({
    filter: (from, to) => !spans.some((span) => touches(span, from, to)),
    filterFrom: Math.min(...spans.map((span) => span.from)),
    filterTo: Math.max(...spans.map((span) => span.to)),
    add,
    sort: true,
  });
}

/**
 * Whether `[from, to]` overlaps `span`. Point ranges count when they sit
 * inside it; a closed span (an edit) also claims its end position.
 */
function touches(span: Span, from: number, to: number): boolean {
  if (from === to) {
    return from >= span.from && (span.closed ? from <= span.to : from < span.to);
  }
  return from < span.to && to > span.from;
}

/** Maps `set` through `changes`, if the document changed. */
function mapSet(set: DecorationSet, changes: ChangeSet | undefined): DecorationSet {
  return changes ? set.map(changes) : set;
}
