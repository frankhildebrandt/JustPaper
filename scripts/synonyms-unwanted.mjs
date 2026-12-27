import { isCrude, isSlur } from "./rude-words.mjs";

/**
 * Words that only put people down in some meanings, or only as a phrase, so
 * the patterns in rude-words.mjs cannot tell. They drop out of every meaning
 * that has the word in front of the colon, or of all behind "*". With "=", the
 * word has to be more than similar.
 */
const UNWANTED = {
  de: `
    *: türken, Gypsy, polnische Wirtschaft, polnisch einkaufen, böhmisch einkaufen, warmer Bruder, bis zur Vergasung, N-Wort
    *: Tschechei, Russerei, Brown Baby, White Trash, Kanak Sprak, Urwaldmusik, Araberdorf, judenfrei, judenrein, Judenzopf
    *: Fremdstämmiger, rumspacken, Asylschmarotzer, Asylantenheim, Leben im falschen Körper, bucklige Verwandtschaft
    *: Judenfilet, Judenlende, Judenlummer, Jüdischer Bolschewismus, Judäo-Bolschewismus, Austauschjude, Vorzugsjude
    *: Kaukasische Rasse, Kaukasoid, Europide, Europider, Mongolenfalte, Schwabenkäfer, Türkendeutsch, Bio-Deutscher
    *: Franzosenkrankheit, feilschen wie im türkischen Basar, Dunkeldeutschland, Der Dumme Rest, volksfremd, Zwergmensch
    *: religiöser Idiot, Religiot, religiöse Idiotie, Religiotie, Hinkebein, Häuptling Silberzunge, Häuptling ondulierte Silberlocke
    homosexuell: warm, andersrum, andersherum, vom anderen Ufer
    schwul: vom anderen Ufer
    Homosexueller: Hinterlader
    Transvestit: Ladyboy, Transi
    Butch: kesser Vater
    Zwitter: Intersex
    Zwittertum: Intersexualität
    Amerikaner: Yankee
    Deutscher: Fritz, Kartoffel, Kraut, Boche, Gummihals, Mof, Schrumpfgermane
    Deutsche: Kartoffeln
    Franzose: Schangel
    Österreicher: Haberer, Ösi
    Preuße: Preiß
    Ostdeutscher: Zoni, Zonendödel
    Russe: Iwan
    Buren: Kapholländer
    Weißer: Weißbrot
    Schwarzer: Farbiger
    Ureinwohner: Eingeborener
    indigen: eingeboren
    Ethnie: Rasse, Typus, Menschentypus
    Butzemann: schwarzer Mann, Buschemann
    fremd: welsch, landfremd
    japanisches Auto: Reisschüssel
    gebrochenes Deutsch: Ausländerdeutsch, Gastarbeiterdeutsch
    Dekadenz: Entartung
    dekadent: entartet
    Jude: Jidd
    Rabbi: Pharisäer
    Katholik: Kathole
    Protestant: Evangele
    Muslim: Musel, Muselmann, Muselman, Muselmane
    Atheist: Gottloser, Gottesleugner
    geistig behindert: blöd, schwachsinnig, blödsinnig, mental retardiert
    geistige Behinderung: Schwachsinn, Blödheit, Idiotie, Imbezilität, Geistesschwäche, mentale Retardierung
    lernbehindert: unverständig, minderbegabt, ungelehrig
    körperbehindert: ein Leben lang gezeichnet, fürs Leben gezeichnet
    retardiert: zurückgeblieben, körperlich zurückgeblieben
    dement: vertrottelt, trottelig, altersblöd, verkalkt
    entstellt: missgebildet, missgestaltet, fehlgebildet
    Verrückter: Geisteskranker, Geistesgestörter, Psychopath, Unzurechnungsfähiger, Schwachsinniger, Kretin
    wahnsinnig: geisteskrank, geistesgestört, psychotisch
    Psychiatrie: Irrenhaus, Irrenanstalt, Klapsmühle, Klapse, Tollhaus, Narrenhaus, Hotel zur lockeren Schraube
    Psychiater: Irrenarzt, Klapsdoktor
    Sonderschule: Dackelschule, Klippschule, Hammeruni
    kleinwüchsiger Mensch: Zwerg, Fips, laufender Meter, abgebrochener Riese, Nabelküsser, Schrumpfgermane
    Kleinwüchsiger: Pygmäe
    kleinwüchsig: kurz geraten, klein und gemein, vertikal herausgefordert, zwergenhaft, unterdimensioniert
    Kleinwüchsigkeit: Zwergwuchs, Minderwuchs
    kommunikationsunfähig: autistisch`,
  en: `
    *: colored person, coloured person, Yellow race, Mongolian race, Caucasoid, Bushman, primitive person, street arab
    *: mental defectiveness, black man's burden, white man's burden
    pagan: ethnic, infidel, gentile
    irreligious: ethnic
    Roma: Bohemian
    aborigine: native
    Asian: Asiatic
    Scottish: Scotch
    black: colored
    mute: dumb
    autistic: sick, ill
    sick: autistic
    =insane: mentally ill, schizophrenic, manic-depressive, hebephrenic
    =mentally ill: insane
    =schizophrenic: insane
    =manic-depressive: insane
    =hebephrenic: insane
    neurotic: mental case
    mental hospital: insane asylum
    Bedlam: madhouse, sanatorium, nuthouse, crazy house, funny house, funny farm, snake pit, nut house, loony bin, booby hatch, cuckoo's nest
    mental deficiency: moronity
    imbecile: changeling
    feebleminded: half-witted, slow-witted, backward
    nanus: dwarf
    hunchback: humpback, crookback
    disabled: unfit
    lame: unfit, gimpy
    unfit: subhuman, disabled, handicapped, crippled, gimpy, lame, halt, halting, maimed, mutilated, humped, hunchbacked, humpbacked, crookback, gibbous, bandy, bowlegged, knock-kneed
    lesbian: tribade
    hermaphrodite: intersex
    sodomite: sodomist, bugger, sod
    milksop: pansy
    homosexual: butch
    butch: homosexual`,
};

/** Coarse phrases, and words that are coarse in these lists but have a plain meaning elsewhere, as "hump" does. */
const COARSE = {
  de: new Set(["vögeln", "flachlegen", "aufgeilen", "blöde Kuh", "Sausack", "Schmierlapp"]),
  en: new Set("hump|shag|screw|screwing|blow job|hand job|jerking off|jacking off|get laid".split("|")),
};

/** Plain terms that the patterns in rude-words.mjs take for something else. */
const HARMLESS = {
  de: new Set(
    ("Homo sapiens|Homo neanderthalensis|Homo novus|Homo-Ehe|Asylantragsteller|Spastik|Spastizität|Erbärmdebild|Mandschurei|Mandschuren|" +
      "Tapisserie|Tapisserieware|atrophische papulosquamöse Dermatitis|Gebärschemel|Idiotikon|Schweizerisches Idiotikon|Luderplatz|Luderführer|" +
      "Bastard-Platane|Bastard-Ulme|Bastardschwert|Bastardtitel|Halsabschneider|Halsabschneiderei").split("|"),
  ),
  en: new Set(
    ("Homo sapiens|Homo sapiens sapiens|crap game|crap shooting|crap-shooter|Pakistani|Pakistani rupee|retardant|retardent|fire-retardant|flame-retardant|spic-and-span|honky-tonk|" +
      "honkytonk|spasticity|Eskimo-Aleut|coon cat|coon bear|cum laude|magna cum laude|summa cum laude|blue tit|bush tit|tit-tat-toe|" +
      "pussy willow|cock-a-hoop|cock-a-leekie|cock-and-bull story|fighting cock|turkey cock|ball cock|Wankel engine|Wankel rotary engine|" +
      "horny layer|horny structure|horny frog|idiot box|boob tube|shittah|shittah tree|shittim|shittimwood").split("|"),
  ),
};

const RULES = Object.fromEntries(Object.entries(UNWANTED).map(([language, list]) => [language, rulesOf(list)]));

/** Takes slurs out of a meaning, and the words that would put someone down there. */
export function withoutUnwanted(terms, language) {
  const present = new Set(["*", ...terms.flatMap(({ text, isSimilar }) => (isSimilar ? [text] : [text, `=${text}`]))]);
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
