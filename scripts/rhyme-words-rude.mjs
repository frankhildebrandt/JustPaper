/** Words that put people down for their origin, faith, disability, sex, or sexuality; never in the lists. */
const SLURS = {
  de: [
    "neger|nigger|kanake|kümmeltürk|polack|schlitzauge|zigeuner|itaker|kameltreiber|untermensch|bimbo(?:s|$)|^mohr(?:en)?$",
    "krüppel|^spasti|^mongos?$|missgeburt|schwuchtel|schwanzlutsch|^tunten?$|^transen?$|^homos?$",
    "hure(?!tt)|huren|nutt(?:e|ig)|fotze|flittchen|(?<!ti)schlampe(?!r)|^luder|^tussis?$|^weibs(?:stück|bild)",
  ],
  en: [
    "^nigger|^negro|^chinks?$|^coons?$|^darkie|^gook|^honky|^kike|^paki|^raghead|^spics?$|^wetback|^wops?$|^gyp(?:ped|s(?:y|ies))?$",
    "^mulatto|^redskin|^sambo|^hebes?$|^goy(?:im)?$|^abos?$|^krauts?$|^gringo|^coloreds$|^mongoloid",
    "^retard|^spastic|^midget|^cripples?$|^dyke|^fag(?:s?$|got)|^queers$|^homos?$|^tranny|^sissy|^sissies|^poofs?$|^nance|^cocksuck",
    "^whore|^slut|^hooker|^harlot|^huss(?:y|ies)|^cunt|^bimbo",
  ],
};

/** Vulgar words and everyday insults; in the lists with a mark, for those who want them. */
const CRUDE = {
  de: [
    "(?:^|ver|lahm|knack|affen)arsch|(?<!ges?m)ärsche|scheiß|schiss|kack|kotz|furz|fürz|^(?:ver|durch|ge|durchge)*fick|piss(?!oir)",
    "pimmel|titte|möse|muschi|dödel|klöten|^(?:flach|ge)?wichs|^(?:ge)?bums|^(?:ge)?vögelt|^vögelst|^vögle(?!in)",
    "idiot(?!ens)|trottel|bastard|drecks(?:au|ack|ä)|hackfresse|dumpfbacke|vollpfosten|mist(?:kerl|stück|vieh|ding)|schlappschw",
    "schweine(?:hund|priester|backe)|lackaffe|dummk[oö]pf|blöd(?:mann|männ|ian)|depp|^penner|halsabschneider",
  ],
  en: [
    "^(?:bull|horse)?shit|^(?:mother)?fuck|^piss|^cock(?:s$|$)|^dick(?:s?$|head)|^puss(?:y|ies)$|^tits?$|^titt(?:y|ies)|^twat|^cum$",
    "^wank|^fart(?!h)|^jizz|^(?:bad|dumb|jack|smart)?ass(?:hole)?(?:s|es)?$|^arse(?:s|hole.*)?$|^boobs?$|^boner|^pricks?$|^dildo",
    "^bitch|^bastard|^idiot|^moron|^imbecile|^cretin|^schmuck|^scumbag|^douche|^bugger|^bollocks|^horny",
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
