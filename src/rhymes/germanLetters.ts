/**
 * German spelling to sounds. Upper case marks a vowel that is spelled long, an
 * apostrophe behind a consonant keeps the vowel in front of it short, and the
 * diphthongs are 1 (ei), 2 (au), and 3 (eu).
 */
const SOUNDS: Record<string, string> = {
  ieh: "I", ie: "I", ih: "I", aa: "A", ah: "A", ee: "E", eh: "E", oo: "O", oh: "O", uh: "U",
  äh: "E", öh: "Ö", üh: "Ü", y: "ü",
  ei: "1", ai: "1", ey: "1", ay: "1", eih: "1", aih: "1", au: "2", auh: "2",
  eu: "3", äu: "3", oi: "3", oy: "3", euh: "3", äuh: "3",
  sch: "S'", ch: "x'", chs: "ks'", ck: "k'", ng: "N'", nk: "Nk", qu: "kw", x: "ks'",
  tz: "c'", zz: "c'", z: "c", c: "k", ph: "f", th: "t", rh: "r", dt: "t'", v: "f", sp: "Sp", st: "St",
};

const SILENT_H = "h(?!eit|(?!ung)[aouäöüy])";
const LETTERS = new RegExp(
  [
    "^s[pt]",
    `ie(?:${SILENT_H})?|(?:[ae][iy]|o[iy]|[aeä]u)(?:${SILENT_H})?`,
    `[aeiouäöü]${SILENT_H}|aa|ee|oo`,
    "^rh|sch|(?<=[wlfd]a|[fwl]u|[sw]e|^o)chs(?!t)|chs(?=[aeiouäöü])|ch|ck|ng|nk|qu|tz|ph|th(?!eit|aus)|dt|([bdfgklmnprstz])\\1",
    ".",
  ].join("|"),
  "g",
);

/** Turns the lower-case `spelling` into sounds; ß stays, as it follows a long vowel. */
export function soundsOf(spelling: string): string {
  return spelling
    .replace(LETTERS, (letters, double) => SOUNDS[letters] ?? (double ? `${double}'` : letters))
    .replace(/(?<=^|[aeiouäöüAEIOUÖÜ123lmnr])s(?=[aeiouäöüAEIOUÖÜ123])/g, "z");
}
