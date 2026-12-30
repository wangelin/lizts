import { splitAmount, TASK_VERB, type Counted } from './amount';
import { mentionsGoods, splitLoose } from './loose';

export type ParsedItem = Counted & { done?: boolean; heading?: boolean; /** Undergrupp. */ level?: 1 };
export type Parsed = {
	title: string;
	items: ParsedItem[];
	/** Titeln stod inte i texten utan är gissad, t.ex. "Handla" för "köp mjölk och ägg". */
	guessed?: boolean;
};

// "[14:22, 2026-03-12] Anna: mjölk", så som WhatsApp m.fl. kopierar meddelanden.
const CHAT_PREFIX = /^\[[\d:.,/\-\s]+(?:[ap]m)?\]\s*[^:]{1,40}:\s*/i;

const BULLETS = [
	/^\[\s*\]\s*/,
	/^\[(x)\]\s*/i,
	/^([☑✅✓✔])\uFE0F?\s*/u,
	/^[•●▪◦·‣○■□☐⬜]\uFE0F?\s*/u,
	/^[-–—*+>]+\s+/,
	/^[-–—*](?=[\p{L}\d])/u,
	/^\(?\d{1,2}[.)](?=\s|\p{L})\s*/u
];

const KNOWN_TITLE =
	/^(?:att göra|att handla|att köpa|handla|inköpslista|handlingslista|shoppinglista|packlista|packa|kom ihåg|att[- ]göra[- ]lista|to[- ]?do|shopping list)$/i;

const NOISE =
	/^(?:hej(?:san|hej)?|hejsan|hallå|tja(?:ba)?|tjena|tack|tackar|kram(?:ar)?|puss|mvh|hälsningar|hi|hello|thanks)(?:\s+(?:\p{L}+|så mycket|på förhand|och kram|på dig))?$/iu;

const POLITE =
	/^(?:(?:hej|hallå|tja|tjena)[^.!?]{0,40}?[\s,]+)?(?:kan|skulle|kunde|vill|hinner|orkar) (?:du|ni)(?: (?:kunna|snälla|också|bara))*\s+/i;

const SHOP =
	/^(?:(?:hej|hallå)[\s,]+)?(?:(?:vi|jag) behöver(?: köpa)?|köpa?(?: hem)?|handla(?: hem)?|ta med(?: dig)?)\s*:?\s+/i;

const REMINDER =
	/^(?:(?:hej|hallå)[\s,]+)?(?:kom ihåg|glöm inte(?: bort)?|tänk på|(?:du|vi|jag|ni) (?:måste|ska|får inte glömma)|påminn mig om)(?: att)?\s+(?=\p{L}|\d)/iu;

// Komma och semikolon, men inte i "1,5 l" och inte inuti parenteser.
const COMMA = /\s*(?:;|(?<!\d),|,(?!\d))(?![^()]*\))\s*/;
const AND = /\s+(?:och|samt|and|&)\s+/i;

function stripBullet(line: string) {
	let bullet = false;
	let done = false;
	for (let again = true; again; ) {
		again = false;
		for (const re of BULLETS) {
			const match = line.match(re);
			if (!match || match[0].length === line.length) continue;
			line = line.slice(match[0].length);
			bullet = again = true;
			if (match[1]) done = true;
		}
	}
	return { text: line, bullet, done };
}

function isNoise(text: string) {
	const words = text
		.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
		.replace(/[\s!.,?:)(<>]+$/, '')
		.trim();
	return !/[\p{L}\d]/u.test(words) || NOISE.test(words);
}

const startsWithVerb = (text: string) => TASK_VERB.test(`${text} `);

/** Delar en löpande mening i delar, eller lämnar den hel om den inte ser ut som en uppräkning. */
function splitSentence(sentence: string, alone: boolean): { parts: string[]; title: string } {
	const request = sentence.replace(POLITE, '');
	const text = request.replace(REMINDER, '');
	const reminder = text !== request;
	const polite = text !== sentence;

	const withoutShop = text.replace(SHOP, '');
	let shop = withoutShop !== text;

	const commas = withoutShop.split(COMMA).filter(Boolean);
	const enumerates =
		commas.length > 2 || (commas.length === 2 && (alone || polite || shop || AND.test(commas[1])));

	let parts = enumerates ? commas : [withoutShop];
	// "glöm inte passet och nycklarna" är två saker, "glöm inte fråga Anna och Olle" är en.
	const [, second] = withoutShop.split(AND);
	const pair = reminder && !!second && (!startsWithVerb(withoutShop) || startsWithVerb(second));
	if (enumerates || shop || pair) {
		const last = parts.pop()!.replace(/^(?:och|samt|and)\s+/i, '');
		parts.push(...last.split(AND));
	} else {
		// "ägg mjölk och bröd", men inte "salt och peppar" på en egen rad i en längre lista.
		const pieces = withoutShop.split(AND);
		const loose = pieces.flatMap((piece) => splitLoose(piece, shop));
		if ((alone || loose.length > pieces.length) && loose.every(mentionsGoods)) parts = pieces;
	}
	parts = parts.flatMap((part) => (startsWithVerb(part) ? [part] : splitLoose(part, shop)));

	// "köp mjölk, ring mormor" är sysslor: behåll verbet. "köp mjölk och ägg" är en inköpslista.
	if (shop && (parts.length === 1 || parts.slice(1).some((part) => TASK_VERB.test(part)))) {
		parts[0] = text.slice(0, text.length - withoutShop.length) + parts[0];
		shop = false;
	}

	if (parts.length > 1 || polite) {
		parts = parts.map((part) => part.replace(/[?!.\s]+$/, '').replace(/[\s,]+tack$/i, ''));
	}
	let title = reminder && alone ? 'Kom ihåg' : '';
	if (shop) title = /^ta med/i.test(text) ? 'Ta med' : 'Handla';
	return { parts, title };
}

// Länkar lämnas orörda, annars slutar de fungera när man kopierar dem.
const capitalize = (text: string) =>
	/^\w+:\/\//.test(text) ? text : text.charAt(0).toLocaleUpperCase('sv') + text.slice(1);

/** Skiljer antalet från namnet, som får stor bokstav. */
export function named(input: string): Counted {
	const { text, ...amount } = splitAmount(input.trim());
	return { text: capitalize(text), ...amount };
}

export function parse(input: string): Parsed {
	const lines = input
		.replace(/[\u200B\u200E\u200F\u2060\uFEFF]/g, '')
		.replace(/\u00A0/g, ' ')
		.split(/\r\n|[\n\r\u2028\u2029]/)
		.map((line) => line.trim().replace(CHAT_PREFIX, '').trim())
		.filter((line) => /[\p{L}\d\p{Extended_Pictographic}]/u.test(line));

	let title = '';
	let guessed = false;
	const items: ParsedItem[] = [];

	// En inledande hälsning räknas inte som början på listan.
	const atStart = () => !title && items.every((item) => !item.heading && isNoise(item.text));

	const addHeading = (text: string) => {
		const [group, ...rest] = text.split(/\s+[>›]\s+/).map(capitalize);
		if (rest.length) {
			// "Frukt > Citrus:"
			items.push({ text: group, heading: true }, { text: rest.join(' > '), heading: true, level: 1 });
		} else if (atStart()) title = capitalize(text);
		else items.push({ text: capitalize(text), heading: true });
	};

	const alone = lines.filter((line) => !isNoise(line)).length === 1;

	for (const line of lines) {
		const { text, bullet, done } = stripBullet(line);

		if (/^[^:]{1,60}:$/.test(text)) {
			addHeading(text.slice(0, -1).trim());
			continue;
		}
		if (bullet) {
			items.push({ text: text.replace(/[,;.\s]+$/, ''), ...(done && { done }) });
			continue;
		}
		if (atStart() && lines.length > 1 && KNOWN_TITLE.test(text)) {
			title = capitalize(text);
			continue;
		}

		for (let sentence of text.split(/(?<=[.!?])\s+(?=\p{Lu}|\p{Extended_Pictographic})/u)) {
			const labelled = sentence.match(/^(\p{L}[^,:]{0,39}):\s+(.+)$/u);
			if (labelled && ![SHOP, POLITE, REMINDER].some((lead) => lead.test(sentence))) {
				if (alone || labelled[2].split(COMMA).length > 1) {
					addHeading(labelled[1].trim());
					sentence = labelled[2];
				}
			}

			const { parts, title: guess } = splitSentence(sentence, alone);
			if (guess && atStart()) {
				title = guess;
				guessed = true;
			}
			for (const part of parts) {
				const clean = part.replace(/[,;.\s]+$/, '').trim();
				if (clean) items.push({ text: clean });
			}
		}
	}

	// Hälsningar och tack plockas bort, men bara om något annat blir kvar.
	const wanted = items.filter((item) => item.heading || !isNoise(item.text));
	const kept = wanted.some((item) => !item.heading) ? wanted : items;

	return { title, ...(guessed && { guessed }), items: kept.map((item) => (item.heading ? item : { ...item, ...named(item.text) })) };
}
