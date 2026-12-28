import { groupBy } from "../groupBy";

/**
 * Strong and mixed verbs with their changed stems: the past, the participle,
 * and the present where it differs. Prefixes need no entries of their own.
 */
const VERBS = `
backen buk gebacken|befehlen befahl befohlen befiehl|beginnen begann begonnen|beißen biss gebissen|bergen barg geborgen birg
bersten barst geborsten birst|biegen bog gebogen|bieten bot geboten|binden band gebunden|bitten bat gebeten|blasen blies geblasen
bleiben blieb geblieben|braten briet gebraten brät|brechen brach gebrochen brich|brennen brannte gebrannt|bringen brachte gebracht
denken dachte gedacht|dreschen drosch gedroschen drisch|dringen drang gedrungen|dürfen durfte gedurft darf|empfehlen empfahl empfohlen empfiehl
essen aß gegessen iss|fahren fuhr gefahren|fallen fiel gefallen|fangen fing gefangen|fechten focht gefochten ficht|finden fand gefunden
flechten flocht geflochten flicht|fliegen flog geflogen|fliehen floh geflohen|fließen floss geflossen|fressen fraß gefressen friss
frieren fror gefroren|gären gor gegoren|gebären gebar geboren gebier|geben gab gegeben gib|gedeihen gedieh gediehen|gehen ging gegangen
gelingen gelang gelungen|gelten galt gegolten gilt|genesen genas genesen|genießen genoss genossen|geschehen geschah geschehen geschieh
gewinnen gewann gewonnen|gießen goss gegossen|gleichen glich geglichen|gleiten glitt geglitten|glimmen glomm geglommen|graben grub gegraben
greifen griff gegriffen|haben hatte gehabt hat|halten hielt gehalten hält|hängen hing gehangen|hauen hieb gehauen|heben hob gehoben|heißen hieß geheißen
helfen half geholfen hilf|kennen kannte gekannt|klingen klang geklungen|kneifen kniff gekniffen|kommen kam gekommen|können konnte gekonnt kann
kriechen kroch gekrochen|laden lud geladen|lassen ließ gelassen|laufen lief gelaufen|leiden litt gelitten|leihen lieh geliehen|lesen las gelesen lies
liegen lag gelegen|lügen log gelogen|mahlen mahlte gemahlen|meiden mied gemieden|melken molk gemolken|messen maß gemessen miss|misslingen misslang misslungen
mögen mochte gemocht mag|müssen musste gemusst muss|nehmen nahm genommen nimm|nennen nannte genannt|pfeifen pfiff gepfiffen|preisen pries gepriesen
quellen quoll gequollen quill|raten riet geraten rät|reiben rieb gerieben|reißen riss gerissen|reiten ritt geritten|rennen rannte gerannt|riechen roch gerochen
ringen rang gerungen|rinnen rann geronnen|rufen rief gerufen|saufen soff gesoffen|saugen sog gesogen|schaffen schuf geschaffen|scheiden schied geschieden
scheinen schien geschienen|scheißen schiss geschissen|schelten schalt gescholten schilt|scheren schor geschoren|schieben schob geschoben|schießen schoss geschossen
schinden schund geschunden|schlafen schlief geschlafen|schlagen schlug geschlagen|schleichen schlich geschlichen|schleifen schliff geschliffen
schließen schloss geschlossen|schlingen schlang geschlungen|schmeißen schmiss geschmissen|schmelzen schmolz geschmolzen schmilz|schneiden schnitt geschnitten
schreiben schrieb geschrieben|schreien schrie geschrien|schreiten schritt geschritten|schweigen schwieg geschwiegen|schwellen schwoll geschwollen schwill
schwimmen schwamm geschwommen|schwinden schwand geschwunden|schwingen schwang geschwungen|schwören schwor geschworen|sehen sah gesehen sieh
sein war gewesen bin bist ist sind seid|senden sandte gesandt|sieden sott gesotten|singen sang gesungen|sinken sank gesunken|sinnen sann gesonnen|sitzen saß gesessen
sollen sollte gesollt|spalten spaltete gespalten|speien spie gespien|spinnen spann gesponnen|sprechen sprach gesprochen sprich|sprießen spross gesprossen
springen sprang gesprungen|stechen stach gestochen stich|stehen stand gestanden|stehlen stahl gestohlen stiehl|steigen stieg gestiegen|sterben starb gestorben stirb
stinken stank gestunken|stoßen stieß gestoßen|streichen strich gestrichen|streiten stritt gestritten|tragen trug getragen|treffen traf getroffen triff
treiben trieb getrieben|treten trat getreten tritt|trinken trank getrunken|trügen trog getrogen|tun tat getan tu|verderben verdarb verdorben verdirb
verdrießen verdross verdrossen|vergessen vergaß vergessen vergiss|verlieren verlor verloren|verlöschen verlosch verloschen verlisch|wachsen wuchs gewachsen
wägen wog gewogen|waschen wusch gewaschen|weben wob gewoben|weichen wich gewichen|weisen wies gewiesen|wenden wandte gewandt|werben warb geworben wirb
werden wurde geworden wird wirst worden|werfen warf geworfen wirf|wiegen wog gewogen|winden wand gewunden|wissen wusste gewusst weiß|wollen wollte gewollt will
wringen wrang gewrungen|ziehen zog gezogen|zwingen zwang gezwungen`;

/** Each changed stem with the verbs it can belong to. */
export const VERBS_OF_STEM: ReadonlyMap<string, readonly string[]> = stemsOf(VERBS);

/** Compared adjectives that no rule leads back to their base. */
export const IRREGULAR_ADJECTIVES: Readonly<Record<string, string>> = {
  besser: "gut",
  best: "gut",
  größt: "groß",
  hoh: "hoch",
  höher: "hoch",
  lieber: "gern",
  liebst: "gern",
  mehr: "viel",
  meist: "viel",
  näher: "nah",
  nächst: "nah",
};

function stemsOf(verbs: string): Map<string, string[]> {
  const rows = verbs.trim().split(/[|\n]/).map((row) => row.split(" "));
  const pairs = rows.flatMap(([verb, ...stems]) => stems.map((stem) => ({ verb, stem })));
  return new Map([...groupBy(pairs, ({ stem }) => stem)].map(([stem, found]) => [stem, found.map(({ verb }) => verb)]));
}

/** Adjectives that take an umlaut in "älter" and "am ältesten", also at the end of others, as in "uralt". */
export const UMLAUT_ADJECTIVE =
  /(?:alt|arg|arm|bang|blass|dumm|fromm|gesund|glatt|grob|groß|hart|jung|kalt|karg|klug|krank|kurz|lang|nah|nass|rot|scharf|schmal|schwach|schwarz|stark|warm)$/;
