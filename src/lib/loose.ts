import { isCountedWord, isQuantity, isUnit } from './amount';
import { formsOf, lookup } from './words';

// Vanliga varor, i grundform. Sammansättningar som "mellanmjölk" känns igen på slutet.
const GOODS = `
mjölk fil filmjölk yoghurt kvarg grädde smör margarin ost halloumi fetaost mozzarella keso kesella crème ägg jäst
bröd limpa fralla baguette tortilla pitabröd knäckebröd korvbröd kex skorpa bulle kaka tårta
kött köttfärs färs korv falukorv bacon skinka salami leverpastej kyckling biff fläskfilé kotlett kebab
fisk lax torsk sill tonfisk räka kräfta kaviar makrill
potatis lök vitlök purjolök morot tomat gurka paprika sallad ruccola spenat broccoli blomkål vitkål kål zucchini
squash aubergine avokado majs majskolv ärta böna lins kikärta svamp champinjon selleri palsternacka rödbeta sparris
ingefära chili persilja dill basilika koriander gräslök timjan rosmarin
äpple päron banan apelsin citron lime clementin mandarin vindruva druva melon mango ananas kiwi persika nektarin
plommon passionsfrukt jordgubbe hallon blåbär lingon bär avocado granatäpple frukt
pasta spaghetti makaron nudel ris couscous bulgur quinoa mjöl vetemjöl havregryn gryn flinga müsli granola
socker salt peppar krydda curry kanel kardemumma bakpulver vaniljsocker sirap honung sylt marmelad mos
ketchup senap majonnäs olja olivolja rapsolja vinäger soja buljong sås pesto salsa hummus tofu dressing krossad
kaffe te kakao juice saft läsk cola vatten mineralvatten öl vin cider is glass
godis choklad chips popcorn nöt cashewnöt jordnöt mandel russin dipp snus
blöja våtservett toapapper toalettpapper hushållspapper servett diskmedel tvättmedel sköljmedel maskindiskmedel
tvål schampo balsam tandkräm tandborste deodorant bomull tops plåster alvedon ipren binda tampong rakblad
batteri glödlampa tändstickor ljus värmeljus soppåse plastpåse bakplåtspapper folie plastfolie kattmat hundmat kattsand
soppa välling barnmat gröt
`
	.trim()
	.split(/\s+/);

const FORMS = new Map([...GOODS.flatMap(formsOf), 'morötter', 'nötter', 'jordnötter', 'cashewnötter'].map((form) => [form, true]));

// Ord som beskriver varan efter sig: "röd lök", "krossade tomater".
const MODIFIER =
	/^(?:röda?|rött|gula?|gult|gröna?|grönt|vita?|vitt|svarta?|svart|bruna?|brunt|stora?|stort|liten|litet|lilla|små|färska?|färskt|frysta?|fryst|rivna?|riven|rivet|krossade?|hela?|helt|skivade?|skivat|hackade?|hackat|malen|malet|malda|rökta?|rökt|torkade?|torkat|kokta?|kokt|söta?|sött|saltade?|osaltat|ekologiska?|ekologiskt|eko|laktosfria?|laktosfritt|glutenfria?|glutenfritt|sockerfria?|sockerfritt|veganska?|veganskt|goda?|gott|billiga?|billigt|nya?|nytt|mörka?|mörkt|ljusa?|ljust|havre|kokos|mandel|soja)$/i;

// Vanliga särskrivningar som ändå är en enda vara: "tomat soppa", "fisk bullar".
const HEAD = /^(?:soppa|sås|juice|saft|buljong|glass|olja|yoghurt|kakor|bullar|färs|te|chips|korv)$/i;
const FLAVOUR =
	/^(?:tomat|kyckling|kött|fisk|lax|apelsin|äpple|päron|citron|jordgubbs?|hallon|blåbärs?|choklad|vanilj|svamp|lök|ris|majs|kanel|is|potatis|curry|ost|nöt|oliv|raps)$/i;

const isGood = (word: string) => lookup(FORMS, word) ?? false;

const hasGood = (words: string[]) => words.some(isGood);

/** "2 mjölk 6 ägg" eller "mjölk 2 ägg 6". */
function splitAtQuantities(words: string[], shop: boolean) {
	// Varje mängd är ett tal, ibland med en enhet efter sig.
	const starts: number[] = [];
	const ends: number[] = [];
	for (let i = 0; i < words.length; i++) {
		if (!isQuantity(words[i])) continue;
		starts.push(i);
		if (words[i + 1] && isUnit(words[i + 1])) i++;
		ends.push(i + 1);
	}
	const after = starts[0] !== 0 && ends.at(-1) === words.length;
	const cuts = [0, ...(after ? ends : starts), words.length];
	const pieces = cuts.slice(1).map((end, i) => words.slice(cuts[i], end)).filter((piece) => piece.length);

	const sure =
		pieces.every(hasGood) ||
		(shop && starts[0] === 0 && pieces.every((piece) => isCountedWord(piece.join(' '))));
	return sure ? pieces : [words];
}

/** "ägg mjölk röd lök" */
function splitAtGoods(words: string[]) {
	const pieces: string[][] = [[]];
	words.forEach((word, i) => {
		const previous = words[i - 1];
		if (previous && isGood(previous) && !(FLAVOUR.test(previous) && HEAD.test(word))) {
			let next = i;
			while (words[next + 1] && MODIFIER.test(words[next])) next++;
			if (isGood(words[next])) pieces.push([]);
		}
		pieces.at(-1)!.push(word);
	});
	return pieces;
}

/** Delar varor som räknats upp utan komma. Är det osäkert lämnas texten hel. */
export function splitLoose(text: string, shop: boolean) {
	const words = text.split(/\s+/);
	if (words.length < 2 || /[()]/.test(text)) return [text];
	return splitAtQuantities(words, shop)
		.flatMap(splitAtGoods)
		.map((piece) => piece.join(' '));
}

export const mentionsGoods = (text: string) => hasGood(text.split(/\s+/));
