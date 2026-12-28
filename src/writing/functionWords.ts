/** German and English words that hold a sentence together and repeat in every good text. */
const FUNCTION_WORDS = new Set(
  (
    "als am an auf aus bei bin bis bist da das dem den der des die dir du ein er es für hab hast hat ich ihm " +
    "ihn ihr im in ist ja man mir mit nur ob seid sie sind so um und uns vom von vor war was wer wie wir wo zu " +
    "zum zur " +
    "aber alle allem allen aller alles auch beim damit dann dass deine deinen deiner denn dein diese " +
    "diesem diesen dieser dieses doch durch eine einem einen einer eines euch euer eure gegen habe " +
    "haben hatte hatten hier ihre ihrem ihren ihrer immer jede jedem jeden jeder jedes kann kein keine " +
    "keinen können mehr mein meine meinem meinen meiner mich muss müssen nach nicht nichts noch oder " +
    "ohne schon sein seine seinem seinen seiner sich sind soll sollen sondern über unser unsere unter " +
    "viel vom wenn werde werden wieder will wird wurde wurden zwischen " +
    "a all am an and any are as at be but by can did do for get got had has he her him his how i if in is it its " +
    "me my no nor not of off on or our out she so the to too up us was we who why you " +
    "about after again been before being could does each every from have here into just like more most " +
    "much must only other over shall should some such than that their them then there these they this " +
    "those very want were what when where which while will with would your yours"
  ).split(" "),
);

export function isFunctionWord(word: string): boolean {
  return FUNCTION_WORDS.has(word.toLowerCase());
}
