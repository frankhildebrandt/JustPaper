import { groupBy } from "../groupBy";
import { withEndings, type Base, type EndingRule } from "./base";

/** The rules of WordNet itself; its irregular forms come with the list. */
const RULES: Record<string, readonly EndingRule[]> = {
  n: [["'s", ""], ["s'", "s"], ["s", ""], ["ses", "s"], ["xes", "x"], ["zes", "z"], ["ches", "ch"], ["shes", "sh"], ["men", "man"], ["ies", "y"]],
  v: [["s", ""], ["ies", "y"], ["es", "e"], ["es", ""], ["ied", "y"], ["ed", "e"], ["ed", ""], ["ing", "e"], ["ing", ""]],
  a: [["er", ""], ["est", ""], ["er", "e"], ["est", "e"], ["ier", "y"], ["iest", "y"]],
};

/** Finds what an English word may be a form of, with `forms` in lines like "went v go". */
export function englishBases(forms: string): (word: string) => Base[] {
  const irregular = groupBy(
    forms.trimEnd().split("\n").map((line) => line.split(" ")),
    ([form]) => form,
  );
  return (word) => {
    const form = word.toLowerCase().replaceAll("’", "'");
    return [
      ...(irregular.get(form) ?? []).map(([, kind, ...base]) => ({ word: base.join(" "), kind })),
      ...Object.entries(RULES).flatMap(([kind, rules]) => withEndings(form, rules).map((base) => ({ word: base, kind }))),
    ];
  };
}
