/** Insults, slurs, and vulgar words the rhyme help never offers. */
const BLOCKED = {
  de: new RegExp(
    [
      "(?:^|ver|lahm|knack|affen)arsch|ärsche|scheiß|kacke|^(?:ver|durch|ge)*fick|pimmel|piss|titte|möse|muschi",
      "^(?:flach)?wichs|wichser|schwanzlutsch|fotze|hure(?!tt)|huren|nutte|flittchen|(?<!ti)schlampe(?!r)|^luder|schwuchtel|^tunten?$|^transen?$",
      "idiot|trottel|bastard|bimbo|drecks(?:au|ä)|hackfresse|dumpfbacke|vollpfosten|missgeburt|miststück|mistkerl|krüppel|^spasti",
      "^neger|nigger|kanake|kümmeltürk|polack|schlitzauge|zigeuner|^mongos?$",
    ].join("|"),
  ),
  en: new RegExp(
    [
      "^(?:bull|horse)?shit|^(?:mother)?fuck|^piss|^cunt|^cock(?:s?$|suck)|^dick(?:s?$|head)|^pussy$|^pussies|^tits?$|^titt(?:y|ies)|^twat",
      "^wank|^fart|^jizz|^ass(?:hole)?s?$|^arsehole|^bitch|^whore|^slut|^hooker|^bastard|^bimbo|^idiot|^moron|^retard|^spastic|^midget",
      "^nigger|^negro|^chink|^coons?$|^darkie|^dyke|^fag(?:s?$|got)|^gook|^honky|^kike|^paki|^raghead|^spics?$|^tranny|^wetback|^wops?$",
    ].join("|"),
  ),
};

export function isBlocked(word, language) {
  return BLOCKED[language].test(word.toLowerCase());
}
