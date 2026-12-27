import { groupBy } from "../groupBy";
import { withEndings, type Base, type EndingRule } from "./base";

/** The rules of WordNet itself; its irregular forms come with the list. */
const RULES: Record<string, readonly EndingRule[]> = {
  n: [["s", ""], ["ses", "s"], ["xes", "x"], ["zes", "z"], ["ches", "ch"], ["shes", "sh"], ["men", "man"], ["ies", "y"]],
  v: [["s", ""], ["ies", "y"], ["es", "e"], ["es", ""], ["ied", "y"], ["ed", "e"], ["ed", ""], ["ing", "e"], ["ing", ""]],
  a: [["er", ""], ["est", ""], ["er", "e"], ["est", "e"], ["ier", "y"], ["iest", "y"]],
};

const GENITIVE: readonly EndingRule[] = [["'s", ""], ["s'", "s"]];

/** Finds what an English word may be a form of, with `forms` in lines like "went v go". */
export function englishBases(forms: string): (word: string) => Base[] {
  const irregular = groupBy(
    forms.trimEnd().split("\n").map((line) => line.split(" ")),
    ([form]) => form,
  );
  const basesOf = (form: string): Base[] => [
    ...(irregular.get(form) ?? []).map(([, kind, ...base]) => ({ word: base.join(" "), kind })),
    ...Object.entries(RULES).flatMap(([kind, rules]) => withEndings(form, rules).map((base) => ({ word: base, kind }))),
  ];
  return (word) => {
    const form = word.toLowerCase().replaceAll("’", "'");
    const owners = withEndings(form, GENITIVE);
    const nouns = [...owners.map((owner) => ({ word: owner, kind: "n" })), ...owners.flatMap(basesOf)];
    return [...basesOf(form), ...nouns.filter(({ kind }) => kind === "n")];
  };
}
