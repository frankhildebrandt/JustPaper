/** Words that put people down for their origin, skin, faith, disability, or sexuality; never in the lists. */
const SLURS = {
  de: [
    "neger|negrid|nigger|kanak(?:e|$)|hottentott|botokud|tschusch|kümmeltürk|polack|schlitzauge|zigeuner|itaker|kameltreiber|untermensch|bimbo(?:s|$)|^mohr(?:en)?$",
    "kaffer|rothaut|rothäut|bleichgesicht|eskimo|mulatt|^mischlinge?$|halbblut|^japse$|^krauts$|^russkis?$|franzmann|^piefke",
    "(?:spaghetti|frosch|reis)fresser|inselaffe|franzacke|^itaka$|tschingg|tschingili|alpenindianer|schluchtenscheiß|saupreiß|gringo|^tatern?$|^zigan$|"
    + "^itzig$|^jud$|asylant|getürkt|schickse|^pfaffen?$",
    "liliputaner|taubstumm|debil|hasenscharte|^spack|^tucken?$",
    "krüppel|spast(?:i|$)|mongol(?:o?ismus|oid)|^mongos?$|missgeburt|schwuchtel|schwulette|^schwuppen?$|schwanzlutsch|^tunten?$|^transen?$|^homos?$",
  ],
  en: [
    "^nigger|^negro|^whit(?:ey|ies)|^chinks?$|^coons?$|^dark(?:y|ie)|^gook|^honky|^kike|^paki|^raghead|^spics?$|^wetback|^wops?$|^gyp(?:ped|s(?:y|ies))?$",
    "^negroid|^eskimos?$|^mulatto|^redskin|^sambo|^hebes?$|^goy(?:im)?$|^abos?$|^krauts?$|^gringo|^coloreds$|^mongol(?:oid|ism)",
    "^micks?$|^boches?$|^shylock|^orientals$",
    "^retard|^spa(?:stic|z)|^midget|^cripples?$|^dyke|^fag(?:s?$|got)|^queers$|^homos?$|^trann(?:y|ies)|^siss|^ponce|^poofs?$|^nance|^cocksuck",
  ],
};

/** Vulgar words and everyday insults; in the lists with a mark, for those who want them. */
const CRUDE = {
  de: [
    "(?:^|ver|lahm|knack|affen)arsch|(?<!ges?m)ärsche|scheiß|schiss|kack|kotz|furz|fürz|^(?:ver|durch|ge|durchge)*fick|piss(?!oir)",
    "pimmel|titte|möse|muschi|dödel|klöten|^(?:flach|ge)?wichs|^(?:ge)?bums|^(?:ge)?vögelt|^vögelst|^vögle(?!in)",
    "idiot(?!ens)|trottel|bastard|drecks(?:au|ack|ä)|hackfresse|dumpfbacke|vollpfosten|mist(?:kerl|stück|vieh|ding)|schlappschw",
    "schweine(?:hund|priester|backe)|lackaffe|(?:dumm|schwach)k[oö]pf|blöd(?:mann|männ|ian)|depp|^penner|halsabschneider",
    "hure(?!tt)|huren|nutt(?:e|ig)|fotze|flittchen|(?<!ti)schlampe(?!r)|^luder|^tuss(?:i|e)|^weibs(?:stück|bild)",
  ],
  en: [
    "^(?:bull|horse)?shit|^(?:mother)?fuck|^piss|^cock(?:s$|$)|^dick(?:s?$|head)|^puss(?:y|ies)$|^tits?$|^titt(?:y|ies)|^twat|^cum$",
    "^wank|^fart(?!h)|^jizz|^(?:bad|dumb|jack|smart)?ass(?:hole)?(?:s|es)?$|^arse(?:s|hole.*)?$|^boobs?$|^boner|^pricks?$|^dildo",
    "^bitch|^bastard|^idiot|^moron|^imbecile|^cretin|^schmuck|^scumbag|^douche|^bugger|^bollocks|^horny",
    "^redneck|^hillbill|^wench",
    "^whore|^slut|^hooker|^harlot|^huss(?:y|ies)|^cunt|^bimbo",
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
