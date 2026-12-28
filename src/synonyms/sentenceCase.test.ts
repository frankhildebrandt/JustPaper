import { expect, it } from "vitest";
import { sentenceCase } from "./sentenceCase";

/** Puts "schön" in place of what stands between the two "|". */
function fitted(marked: string): string {
  const [front, replaced, back] = marked.split("|");
  const text = front + replaced + back;
  return sentenceCase("schön", text, text, { from: front.length, to: front.length + replaced.length });
}

it.each(["|Hübsch| ist", "Ja. |Hübsch| ist", "Ja?\n|Hübsch|", "„|Hübsch|“", "Ja! – |Hübsch|", "||", "1) |Hübsch|", "- [x] |Hübsch|", "* [ ] ||", "Er sagt: „|Hübsch| ist"])(
  "begins with a capital in %j",
  (marked) => expect(fitted(marked)).toBe("Schön"),
);

it.each(["Es ist |hübsch|", "das |Hübsche| ist", "Ja, |hübsch|", "|hübsch| ist", "Es ist ||", "am 3.12 |hübsch|", "- [x] |hübsch|", "1) Es ist ||", "(1) Es ist |hübsch|"])(
  "keeps the case of the dictionary in %j",
  (marked) => expect(fitted(marked)).toBe("schön"),
);
