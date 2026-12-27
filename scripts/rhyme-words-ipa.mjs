/** Phonetic script to the sound letters of src/rhymes/germanSound.ts, in this order. */
const SOUNDS = [
  [/[/ʔ.‿ ]/g, ""], [/[iɪ]̯(?=[ˈˌaoeəuɔɛ])/g, "j"],
  [/a[ɪi]̯/g, "1"], [/a[ʊu]̯/g, "2"], [/ɔ[ɪʏiy]̯/g, "3"],
  [/ɐ̯/g, "r"], [/ɐ/g, "@r"], [/ə/g, "@"], [/([nlmŋ])̩/g, "@$1"],
  [/t͡s/g, "c"], [/t͡ʃ/g, "tS"], [/d͡ʒ/g, "dZ"], [/[ʁʀɾ]/g, "r"],
  [/[ɛeä]ː/g, "E"], [/iː/g, "I"], [/yː/g, "Ü"], [/øː/g, "Ö"], [/[aɑ]ː/g, "A"], [/uː/g, "U"], [/oː/g, "O"],
  [/ʊ/g, "u"], [/ɔ/g, "o"], [/[œø]/g, "ö"], [/[ʏy]/g, "ü"], [/ɪ/g, "i"], [/ɛ/g, "e"],
  [/[çχ]/g, "x"], [/@ŋ|ŋ̍/g, "@n"], [/ŋ/g, "N"], [/ʃ/g, "S"], [/ʒ/g, "Z"], [/v/g, "w"], [/ɡ/g, "g"],
  [/ts/g, "c"], [/[̯͡ʰ̥ʲ̃]/g, ""], [/aj(?=@)/g, "1"], [/oj(?=@)/g, "3"],
];
const FIRST_VOWEL = /[aeiouöü@AEIOUÖÜ123].*/;

/** Reads the lines "word TAB /ipa/, /ipa/" into the rhyming tails of each word. */
export function ipaTails(lines) {
  return new Map(
    lines.map((line) => {
      const [word, spoken = ""] = line.split("\t");
      return [word, spoken.split(", ").flatMap(tailsOf)];
    }),
  );
}

/** One tail for each stressed vowel; vowels behind the stress lose their length. */
function tailsOf(ipa) {
  const sounds = SOUNDS.reduce((text, [phonetic, letter]) => text.replace(phonetic, letter), ipa.normalize("NFC"));
  const parts = /[ˈˌ]/.test(sounds) ? sounds.split(/(?=[ˈˌ])/) : [sounds];
  return parts.flatMap((part, index) => {
    const isStressed = parts.length === 1 || /^[ˈˌ]/.test(part);
    const tail = isStressed && FIRST_VOWEL.exec(parts.slice(index).join("").replace(/[ˈˌ]/g, ""))?.[0];
    return tail ? [tail[0] + tail.slice(1).replace(/[AEIOUÖÜ]/g, (vowel) => vowel.toLowerCase())] : [];
  });
}
