import { isCrude, isSlur } from "./rude-words.mjs";

/**
 * Words that only put people down in some meanings, or only as a phrase, so
 * the patterns in rude-words.mjs cannot tell. They drop out of every meaning
 * that has the word in front of the colon, or of all behind "*".
 */
const UNWANTED = {
  de: `
    *: türken, Gypsy, polnische Wirtschaft, polnisch einkaufen, böhmisch einkaufen, warmer Bruder, bis zur Vergasung, N-Wort
    *: Tschechei, Russerei, Brown Baby, White Trash, Kanak Sprak, Urwaldmusik, Araberdorf, judenfrei, judenrein, Judenzopf
    *: Fremdstämmiger, rumspacken, Asylschmarotzer, Asylantenheim, Leben im falschen Körper, bucklige Verwandtschaft
    homosexuell: warm, andersrum, andersherum, vom anderen Ufer
    schwul: vom anderen Ufer
    Homosexueller: Hinterlader
    Transvestit: Ladyboy, Transi
    Amerikaner: Yankee
    Deutscher: Fritz, Kartoffel, Kraut, Boche, Gummihals, Mof, Schrumpfgermane
    Franzose: Schangel
    Jude: Jidd
    Katholik: Kathole
    Protestant: Evangele
    Muslim: Musel, Muselmann, Muselman, Muselmane
    Ostdeutscher: Zoni, Zonendödel
    Russe: Iwan
    Buren: Kapholländer
    geistig behindert: blöd, schwachsinnig, blödsinnig
    kleinwüchsiger Mensch: Zwerg, Fips, laufender Meter, abgebrochener Riese, Nabelküsser, Schrumpfgermane
    kleinwüchsig: kurz geraten, klein und gemein, vertikal herausgefordert, zwergenhaft, unterdimensioniert
    Kleinwüchsigkeit: Zwergwuchs
    kommunikationsunfähig: autistisch`,
  en: `
    *: colored person, coloured person, deaf-and-dumb, deaf-mute
    pagan: ethnic
    irreligious: ethnic
    black: colored
    mute: dumb
    disabled: unfit
    lame: unfit, gimpy
    unfit: disabled, handicapped, crippled, gimpy, lame, halt, halting, maimed, mutilated, humped, hunchbacked, humpbacked, crookback, gibbous, bandy, bowlegged, knock-kneed
    homosexual: butch
    butch: homosexual`,
};

/** Coarse words that their source gives a milder note, or none. */
const COARSE = {
  de: new Set("vögeln|rumvögeln|poppen|brunzen|strunzen|notgeil|rallig|Samenstau|Pussy|Dreckskerl".split("|")),
  en: new Set(
    ("hump|shag|screw|screwing|blowjob|blow job|hand job|jerking off|jacking off|nookie|nooky|pecker|shtup|minge|arsehole|prickteaser|get laid|" +
      "turd|crap|crappy|dogshit|chickenshit|diddlyshit|diddly-shit|bunghole|skank|trollop|strumpet").split("|"),
  ),
};

/** Plain terms that the patterns in rude-words.mjs take for something else. */
const HARMLESS = {
  de: new Set(
    ("Homo sapiens|Homo neanderthalensis|Homo novus|Homo-Ehe|Asylantragsteller|Spastik|Spastizität|Erbärmdebild|Mandschurei|Mandschuren|" +
      "Tapisserie|Tapisserieware|atrophische papulosquamöse Dermatitis|Gebärschemel|Idiotikon|Schweizerisches Idiotikon|Luderplatz|Luderführer|" +
      "Bastard-Platane|Bastard-Ulme|Bastardschwert|Bastardtitel|Halsabschneider|Halsabschneiderei").split("|"),
  ),
  en: new Set(
    ("Homo sapiens|Homo sapiens sapiens|Pakistani|Pakistani rupee|retardant|retardent|fire-retardant|flame-retardant|spic-and-span|honky-tonk|" +
      "honkytonk|spasticity|Eskimo-Aleut|coon cat|coon bear|cum laude|magna cum laude|summa cum laude|blue tit|bush tit|tit-tat-toe|" +
      "pussy willow|cock-a-hoop|cock-a-leekie|cock-and-bull story|fighting cock|turkey cock|ball cock|Wankel engine|Wankel rotary engine|" +
      "horny layer|horny structure|horny frog|idiot box|boob tube|shittah|shittah tree|shittim|shittimwood").split("|"),
  ),
};

const RULES = Object.fromEntries(Object.entries(UNWANTED).map(([language, list]) => [language, rulesOf(list)]));

/** Takes slurs out of a meaning, and the words that would put someone down there. */
export function withoutUnwanted(terms, language) {
  const present = new Set(["*", ...terms.map(({ text }) => text)]);
  const unwanted = new Set(RULES[language].filter(({ where }) => present.has(where)).flatMap(({ words }) => words));
  return terms.filter(({ text }) => !unwanted.has(text) && !isRude(text, language, isSlur));
}

/** Whether `test`, one of rude-words.mjs, holds for the term or one of its words. */
function isRude(text, language, test) {
  return !HARMLESS[language].has(text) && [text, ...text.split(/[ -]/)].some((word) => test(word, language));
}

export function isCoarse(text, language) {
  return COARSE[language].has(text) || isRude(text, language, isCrude);
}

function rulesOf(list) {
  return list.trim().split("\n").map((line) => {
    const [where, words] = line.trim().split(": ");
    return { where, words: words.split(", ") };
  });
}
