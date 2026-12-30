/** Hur många eller hur mycket. Saknas `amount` är det en, helt enkelt. */
export type Amount = { amount?: number; unit?: string };
export type Counted = Amount & { text: string };

// Första formen används i ental, andra i flertal. Resten är andra sätt att skriva samma sak.
const UNITS: Record<string, string[]> = {
	st: ['st', 'st', 'stycken', 'styck'],
	g: ['g', 'g', 'gr', 'gram'],
	hg: ['hg', 'hg', 'hekto'],
	kg: ['kg', 'kg', 'kilo'],
	ml: ['ml', 'ml'],
	cl: ['cl', 'cl'],
	dl: ['dl', 'dl', 'deciliter'],
	l: ['l', 'l', 'liter'],
	krm: ['krm', 'krm'],
	tsk: ['tsk', 'tsk'],
	msk: ['msk', 'msk'],
	paket: ['paket', 'paket', 'pkt', 'pack', 'förp', 'förpackning', 'förpackningar'],
	burk: ['burk', 'burkar'],
	påse: ['påse', 'påsar'],
	flaska: ['flaska', 'flaskor'],
	ask: ['ask', 'askar'],
	låda: ['låda', 'lådor'],
	kartong: ['kartong', 'kartonger'],
	rulle: ['rulle', 'rullar'],
	tub: ['tub', 'tuber'],
	skiva: ['skiva', 'skivor'],
	klyfta: ['klyfta', 'klyftor'],
	knippe: ['knippe', 'knippen'],
	nät: ['nät', 'nät'],
	bit: ['bit', 'bitar'],
	flak: ['flak', 'flak'],
	back: ['back', 'backar']
};

const CANONICAL = new Map(
	Object.entries(UNITS).flatMap(([unit, forms]) => forms.map((form) => [form, unit] as const))
);

// Enheter som går att räkna om till varandra.
const SCALES: Record<string, number>[] = [
	{ g: 1, hg: 100, kg: 1000 },
	{ ml: 1, cl: 10, dl: 100, l: 1000 }
];

const WORDS: Record<string, number> = {
	en: 1, ett: 1, två: 2, tre: 3, fyra: 4, fem: 5, sex: 6, sju: 7, åtta: 8, nio: 9, tio: 10
};
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 };

const UNIT = `(?<unit>${[...CANONICAL.keys()].sort((a, b) => b.length - a.length).join('|')})\\.?`;
const NUMBER = String.raw`(?<number>\d{1,5}(?:[.,]\d{1,3})?|1/2|1/4|3/4|[½¼¾])`;
const WORD = `(?<number>${Object.keys(WORDS).join('|')})`;

const PATTERNS = [
	new RegExp(`^${NUMBER}\\s*${UNIT}\\s+(?<text>\\p{L}.*)$`, 'iu'), // 1,5 kg potatis
	new RegExp(`^${WORD}\\s+${UNIT}\\s+(?<text>\\p{L}.*)$`, 'iu'), // två paket smör
	new RegExp(`^${NUMBER}(?:\\s*[x×*])?\\s+(?<text>\\p{L}.*)$`, 'iu'), // 2 mjölk, 2x mjölk
	new RegExp(`^${WORD}\\s+(?<text>\\p{L}.*)$`, 'iu'), // två mjölk
	new RegExp(`^(?<text>\\p{L}.*?),?\\s+\\(?${NUMBER}\\s*${UNIT}\\)?$`, 'iu'), // mjölk 2 l
	new RegExp(`^(?<text>\\p{L}.*?)\\s+\\(?(?:[x×*]\\s*${NUMBER}|${NUMBER.replace('number', 'after')}\\s*[x×*])\\)?$`, 'iu'), // mjölk x2
	/^(?<text>\p{L}.*?)\s+\((?<number>\d{1,3})\)$/u, // mjölk (2)
	/^(?<text>\p{L}[^\s\d]*(?:\s+\p{L}[^\s\d]*){0,2})\s+(?<number>\d{1,2})$/u // passionsfrukt 2, röd lök 2
];

// "24 december", "10 min promenad" och "kapitel 4" är inte antal.
const NOT_COUNTED =
	/^(?:[x×*]|januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december|jan|feb|apr|aug|sept?|okt|nov|dec|min|minut(?:er)?|minuters|h|tim|timm(?:e|ar)|dag(?:ar)?|veck(?:a|or)|månad(?:er)?|år|rätters|procent|kr|kronor|km|m|cm|mm)(?![\p{L}])/iu;
const NUMBERED =
	/(?:^|\s)(?:kl|klockan|omega|storlek|strl|kapitel|kap|sida|sidan|vecka|v|rum|sal|buss|linje|spår|gate|nummer|nr|steg|del|dag|version|januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)$/iu;

const QUANTITY = new RegExp(
	`^(?:\\d{1,5}(?:[.,]\\d{1,3})?(?:x|${[...CANONICAL.keys()].join('|')})?|x\\d{1,3}|1/2|1/4|3/4|[½¼¾]|${Object.keys(WORDS).slice(2).join('|')})$`,
	'iu'
);

/** Ett ensamt ord som "2", "2st", "x2" eller "två". */
export const isQuantity = (word: string) => QUANTITY.test(word);
export const isUnit = (word: string) => CANONICAL.has(word.toLowerCase());
/** Är det här ett antal av något, och inte t.ex. "24 december"? */
export const isCountedWord = (text: string) => {
	const { text: name, amount } = splitAmount(text);
	return name !== text && (amount ?? 1) > 0 && /\p{L}{2}/u.test(name);
};

/** Sysslor räknas inte: två "ring mormor" är fortfarande ett samtal. */
export const TASK_VERB =
	/^(?:köpa?|hämta|ring|ringa|(?:av|om)?boka|betala|swisha|lämna|fixa|ordna|städa|tvätta|handla|maila|mejla|skicka|skriva?|svara|fråga|prata|kolla|leta|hitta|beställa?|anmäla?|förnya|uppdatera|installera|planera|packa|plocka|rensa|diska|mata|gå|åka?|köra?|byta?|laga|vattna|träna|läsa|möta|stänga?|släcka?|ta|be|gratta|gratulera|påminna?)\s/i;

/** Mjölk och strumpor går att räkna, "ring banken" och "mamma fyller år på fredag" gör det inte. */
export function isThing(item: Counted) {
	if (TASK_VERB.test(item.text)) return false;
	if (item.amount !== undefined) return true;
	return item.text.split(/\s+/).length <= 3 && !/\d[:.]\d\d|[?!]|:\/\//.test(item.text);
}

const round = (value: number) => Math.round(value * 1000) / 1000;

function toNumber(raw: string) {
	const [top, bottom] = raw.split('/');
	if (bottom) return Number(top) / Number(bottom);
	return FRACTIONS[raw] ?? WORDS[raw.toLowerCase()] ?? Number(raw.replace(',', '.'));
}

/** "En" och "1 st" är samma sak som inget antal alls. */
const tidy = (amount: number, unit?: string): Amount =>
	unit || amount !== 1 ? { amount: round(amount), unit } : { amount: undefined, unit: undefined };

/** "1,5 kg potatis" blir potatis, 1,5 och kg. */
export function splitAmount(text: string): Counted {
	if (!TASK_VERB.test(text)) {
		for (const pattern of PATTERNS) {
			const groups = text.match(pattern)?.groups;
			if (!groups) continue;
			const raw = groups.number ?? groups.after;
			const amount = toNumber(raw);
			const unit = groups.unit && CANONICAL.get(groups.unit.toLowerCase());
			// "En bok till Anna" ska få heta så.
			if (!unit && WORDS[raw.toLowerCase()] === 1) continue;
			if (!(amount > 0) || NOT_COUNTED.test(groups.text) || NUMBERED.test(groups.text)) continue;
			return { text: groups.text, ...tidy(amount, unit === 'st' ? undefined : unit) };
		}
	}
	return { text, amount: undefined, unit: undefined };
}

export function amountLabel({ amount, unit }: Amount) {
	if (amount === undefined) return '';
	const number = amount.toLocaleString('sv-SE', { maximumFractionDigits: 3, useGrouping: false });
	return unit ? `${number} ${UNITS[unit]?.[amount === 1 ? 0 : 1] ?? unit}` : number;
}

export const label = (item: Counted) => `${amountLabel(item)} ${item.text}`.trim();

/** Summan av två mängder, eller undefined om de inte går att lägga ihop, t.ex. paket och gram. */
export function sum(a: Amount, b: Amount): Amount | undefined {
	const [x, y] = [a.amount ?? 1, b.amount ?? 1];
	if (a.unit === b.unit) return tidy(x + y, a.unit);
	if (!a.unit || !b.unit) return;
	const scale = SCALES.find((scale) => a.unit! in scale && b.unit! in scale);
	if (!scale) return;
	const unit = scale[a.unit] > scale[b.unit] ? a.unit : b.unit;
	return tidy((x * scale[a.unit] + y * scale[b.unit]) / scale[unit], unit);
}

/** Nästa steg uppåt eller nedåt. Undefined betyder att det inte går att minska mer. */
export function step({ amount = 1, unit }: Amount, direction: 1 | -1): Amount | undefined {
	let next: number;
	if (unit === 'g' || unit === 'ml') {
		next = amount + direction * (amount > 100 || (amount === 100 && direction > 0) ? 100 : 10);
	} else {
		next = direction > 0 ? Math.floor(amount) + 1 : Math.ceil(amount) - 1;
	}
	return next > 0 ? tidy(next, unit) : undefined;
}
