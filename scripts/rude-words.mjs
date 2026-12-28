/** Words that put people down for their origin, skin, faith, disability, or sexuality; never in the lists. */
const SLURS = {
  de: [
    "neger|negrid|nigger|kanak(?:e|$)|hottentott|botokud|tschusch|kümmeltürk|polack|schlitzauge|zigeuner|itaker|kameltreiber|untermensch|bimbo(?:s|$)|^mohr(?:en)?$",
    "kaffer|rothaut|rothäut|bleichgesicht|eskimo|mulatt|^mischlinge?$|halbblut|^japse$|^krauts$|^russkis?$|franzmann|^piefke",
    "(?:spaghetti|frosch|reis)fresser|inselaffe|franzacke|^itaka$|tschingg|tschingili|alpenindianer|schluchtenscheiß|saupreiß|gringo|^tatern?$|^zigan$|"
    + "^itzig$|^jud$|asylant|getürkt|schickse|^pfaffen?$",
    "^squaws?$|^mohrenk[oö]pf|^sarazenen?$|^mohammedaner|^islamit(?:en)?$|umvolkung|^schwarzafrika|^langnasen?$|^oberindianer|^plattfußindianer",
    "liliputaner|taubstumm|debil|hasenscharte|^spack|^tucken?$|^wolfsrachen$|^kampflesben?$|^tunt(?:ig|enhaft)",
    "krüppel|spast(?:i|$)|mongol(?:o?ismus|oid)|^mongos?$|missgeburt|schwuchtel|schwulette|^schwuppen?$|schwanzlutsch|^tunten?$|^transen?$|^homos?$",
  ],
  en: [
    "^nigger|^negro|^whit(?:ey|ies)|^chinks?$|^coons?$|^dark(?:y|ie)|^gook|^honky|^kike|^paki|^raghead|^spics?$|^wetback|^wops?$|^gyp(?:ped|s(?:y|ies))?$",
    "^negroid|^eskimos?$|^mulatto|^redskin|^sambo|^hebes?$|^goy(?:im)?$|^abos?$|^krauts?$|^gringo|^coloreds$|^mongol(?:oid|i(?:ani)?sm)",
    "^micks?$|^boches?$|^shylock|^orientals$|^gips(?:y|ies)|^hindoo|^es[qk]uimau|^golliwog|^kaff?irs?$|^hottentot|^squaw(?!k)|^half-(?:breed|caste)",
    "^papis[tm]|^popish|^popery|^romish|^romanis[mt]|^moham+edan|^muham+[ae]dan|^annam(?:ite|ese)|^limeys?$|^welch|^welsher|^scotch(?:wo)?m[ae]n$",
    "^retard|^spa(?:stic|z)|^midget|^cripples?$|^dyke|^fag(?:s?$|got)|^queers$|^homos?$|^trann(?:y|ies)|^siss|^ponce|^poofs?$|^nance|^cocksuck|^cissy|^cissies|^shirtlifter|^hare-?lip|^deaf-(?:and-)?(?:dumb|mut)",
  ],
};

/** Vulgar words and everyday insults; in the lists with a mark, for those who want them. */
const CRUDE = {
  de: [
    "(?:^|ver|lahm|knack|affen)arsch|(?<!ges?m)ärsche|scheiß|schiss|kack|kotz|furz|fürz|^(?:ver|durch|ge|durchge)*fick|piss(?!oir)",
    "pimmel|titte|möse|muschi|dödel|klöten|^(?:flach|ge)?wichs|^(?:ge)?bums|^(?:ge)?vögelt|^vögelst|^vögle(?!in)",
    "idiot(?!ens)|trottel|bastard|dreck(?:s(?:au|ack|ä|kerl)|schwein)|hackfresse|dumpfbacke|vollpfosten|mist(?:kerl|stück|vieh|ding)|schlappschw",
    "schweine(?:hund|priester|backe)|lackaffe|(?:dumm|schwach)k[oö]pf|blöd(?:mann|männ|ian)|depp|^penner|halsabschneider",
    "hure(?!tt)|huren|nutt(?:e|ig)|fotze(?!l)|hinterfotzig|flittchen|(?<!ti)schlampe(?!r)|^luder|^tuss(?:i|e)|^weibs(?:stück|bild)",
    "^poppen$|rumvögeln|^brunz|^strunzen$|notgeil|^rallig|samenstau|^pussys?$|^bitch(?:es)?$|^kretin(?!is)|^schwachsinnige[nr]?$",
  ],
  en: [
    "^(?:bull|horse|dog|chicken|diddly-?)?shit|^(?:mother)?fuck|^piss|^cock(?:s$|$)|^dick(?:s?$|head)|^puss(?:y|ies)$|^tits?$|^titt(?:y|ies)|^twat|^cum$",
    "^wank|^fart(?!h)|^jizz|^(?:bad|dumb|jack|smart)?ass(?:hole)?(?:s|es)?$|^arse(?:s|hole.*)?$|^boobs?$|^boner|^pricks?$|^dildo",
    "^bitch|^bastard|^idiot|^moron|^imbecil|^cretin|^schmuck|^scumbag|^douche|^bugger|^bollocks|^horny",
    "^redneck|^hillbill|^wench",
    "^whore|^slut|^hooker|^harlot|^huss(?:y|ies)|^cunt|^bimbo",
    "^(?:blow|hand)jobs?$|^nook(?:ie|y)$|^peckers?$|^shtup|^minge$|^prickteaser|^turds?$|^crap(?:p(?:y|ed|ing|er))?$|^bungholes?$|^skank|^trollops?$|^strumpets?$",
  ],
};

export function isSlur(word, language) {
  return isOneOf(SLURS[language], word);
}

export function isCrude(word, language) {
  return isOneOf(CRUDE[language], word);
}

function isOneOf(patterns, word) {
  return new RegExp(patterns.join("|"), "i").test(word);
}
