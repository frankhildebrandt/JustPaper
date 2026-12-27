/**
 * Words whose spelling misleads, written the way they sound: a double
 * consonant follows a short vowel, an h stretches the vowel in front of it,
 * and an accent marks the stress.
 */
const WORDS: Record<string, readonly string[]> = {
  modern: ["modérn", "mohdern"],
  weg: ["wegg"],
  Bucht: ["bucht"],
  Flucht: ["flucht"],
  Sucht: ["sucht"],
};

/** Short words with a short vowel in front of their only final consonant. */
const SHORT =
  /^(?:a[bmn]|b[iu]s|bin|chef|clip|club|da[ns]|des|drin|dr?um|es|fan|fit|flop|gag|grog|h[ai]t|hin|hip|hit|hop|i[mn]|job|ma[ns]|mit|mob|ob|plus|pop|r?an|rum|dran|slip|snob|step|top|trip|um|v[ou][mn]|was|wes|z[uo]m)$/;

/** Beginnings of words; what follows them stays as it is, "$" allows nothing. */
const STEMS = `
  abend=ahbend aktie=aktje allein=alléin ander=annder arbeit=árbeit art$=ahrt arten$=ahrten arzt=ahrzt
  atm=ahtm baby=behbi bart$=bahrt benzin=benzíhn beton=betóng bläst=blähst brach=brahch bräch=brähch
  bracht=bracht buch=buhch büch=bühch büchs=bücks büro=büróh chance=schangse computer=kompjuhter cool=kuhl
  deal=dihl disziplin=disziplíhn düster=dühster erd=ehrd erst=ehrst experte=expérte extern=extérn
  extrem=extréhm fabrik=fabríhk familie=famíhlje ferien=féhrjen fluch=fluhch flüch=flühch flücht=flücht
  gebet$=gebéht gegend=géhgend gestrig=géstrig hallo=hallóh handy=hendi heimat=héimat heirat=héirat
  herd=hehrd hoch=hohch höchst=höhchst hörd=höhrd hotel=hotéll hust=huhst ideal=ideáhl intern=intérn
  internet=ínternet inzwischen=inzwíschen italien=itáhljen jemand=jéhmand juwel=juwéhl kaffee=káffe
  kalender=kalénder kamel=kaméhl kamin=kamíhn kapitel=kapíttel karriere=karriéhre kaserne=kasérne keks=kehks
  kloster=klohster komet=koméht komödie=komöhdje konkret=konkréht konzern=konzérn konzert=konzért
  kriteri=kritéhrj kritik=kritíhk kuchen=kuhchen lädt=lähdt lady=lehdi laterne=latérne lebendig=lebéndig
  legende=legénde linie=líhnje löst=löhst mäd=mähd magazin=magazíhn magnet=magnéht mäld=mähld
  märchen=mährchen materie=matéhrje medien=mehdjen medizin=medizíhn millimeter=milliméhter moderne=modérne
  monat=móhnat mond=mohnd musik=musíhk nach$=nahch nächst=nähchst naiv=naíhf niemand=níemand obst=ohbst
  okay=okéh orchester=orchéster oster=ohster ostern=ohstern paket=pakéht papst=pahpst pferd=pfehrd
  physik=fisíhk planet=planéht poet=poéht politik=politíhk prinzipien=prinzíhpjen problem=probléhm
  prophet=proféht prost=prohst pust=puhst quer=kwehr rakete=rakéhte rätsel=rähtsel republik=republíhk
  schalt=schallt schläf=schlähf schönst=schöhnst schubs=schupps schwert=schwehrt sechst=seckst
  semester=seméster serie=séhrje show=schoh spanien=spahnjen sprach=sprahch spräch=sprähch stach=stahch
  stachel=stachel stets=stehts studie=stuhdje such=suhch system=süstéhm tapete=tapéhte team=tihm
  termin=termíhn tragödie=tragöhdje trompete=trompéhte trost=trohst tröst=tröhst tuch=tuhch tüch=tühch
  viertel=virtel vierz=virz vitamin=vitamíhn vollend=vollénd wächst=wäckst wart=warrt werd=wehrd wert=wehrt
  widm=widdm wochenend=wochenénd wuchs=wuhks wüst=wühst zart=zahrt zentimeter=zentiméhter
`;

const SOUND_OF_STEM = new Map(
  STEMS.trim()
    .split(/\s+/)
    .map((pair) => pair.split("=") as [string, string]),
);

const STEM = new RegExp(
  `^(?:${[...SOUND_OF_STEM.keys()].sort((a, b) => b.length - a.length).join("|")})`,
);

/** Endings of foreign words, and vowels that German keeps apart. */
const ENDINGS: readonly (readonly [RegExp, string])[] = [
  [/(?<=[äöü])(?=[bdfmnrt]chen$)/, "h"],
  [/(?<=.{3})eur(?=(?:e|s|en)?$)/, "öhr"],
  [/(?<=gar|et|cour|blam|mass|pass|mont|port|bot|spion)age(?=n?$)/, "ahsche"],
  [/(?<=[^aeou])in(?=e[nrs]?$)/, "ihn"],
  [/(?<![db]|ch)ien(?=[tz])/, "jen"],
  [/iell/, "jell"],
  [/(?<=[rpntgs])ien$/, "ihen"],
  [/(?<=t)oren$/, "ohren"],
  [/een$/, "ehen"],
  [/(?<=[aeiou])v(?=[aeiou])/, "w"],
  [/y(?=s?$)/, "i"],
];

/** The ways a word is spoken, if its exact form is an exception. */
export function spokenWord(word: string): readonly string[] | undefined {
  return Object.hasOwn(WORDS, word) ? WORDS[word] : undefined;
}

/** Whether the lower-case `stem` begins like one of the exceptions. */
export function isIrregular(stem: string): boolean {
  return STEM.test(stem);
}

/** Writes the lower-case `stem` the way it sounds. */
export function spokenStem(stem: string): string {
  if (SHORT.test(stem)) {
    return stem + stem.slice(-1);
  }
  const known = stem.replace(STEM, (match) => SOUND_OF_STEM.get(match) ?? SOUND_OF_STEM.get(`${match}$`)!);
  return ENDINGS.reduce((spelling, [ending, sound]) => spelling.replace(ending, sound), known);
}
