import { isThing, sum } from './amount';
import type { Parsed, ParsedItem } from './parse';

export type Item = ParsedItem & {
	id: string;
	done: boolean;
	/** Ihopfälld, bara för rubriker och bara i den här telefonen. */
	collapsed?: boolean;
	/** När innehållet respektive bocken ändrades senast, se sync.ts. */
	at?: number;
	doneAt?: number;
};

export const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
export const toItem = (item: ParsedItem): Item => ({ ...item, id: newId(), done: item.done ?? false });

export const normalize = (text: string) =>
	text.toLocaleLowerCase('sv').replace(/\s+/g, ' ').replace(/[\s.,!]+$/, '').trim();

/** Tomat/tomater, gurka/gurkor, bulle/bullar, äpple/äpplen. */
function isPluralOf(plural: string, singular: string) {
	if (singular.length < 3) return false;
	if (['ar', 'er', 'n'].some((ending) => plural === singular + ending)) return true;
	return (
		(singular.endsWith('a') && plural === singular.slice(0, -1) + 'or') ||
		(singular.endsWith('e') && plural === singular.slice(0, -1) + 'ar')
	);
}

/** Namnet som två saker kan dela, eller undefined om det är olika saker. */
function sharedName(a: string, b: string) {
	const [x, y] = [normalize(a), normalize(b)];
	if (x === y || isPluralOf(x, y)) return a;
	if (isPluralOf(y, x)) return b;
}

const SEPARATOR = '\n';
const keyOf = (path: string[]) => path.map((name) => normalize(name) + SEPARATOR).join('');

/** Gruppen varje rad står i, som en nyckel. Tom utanför grupperna. */
export function sections(items: Item[]) {
	let path: string[] = [];
	return items.map((item) => {
		if (item.heading) path = item.level ? [...path.slice(0, 1), item.text] : [item.text];
		return keyOf(path);
	});
}

function absorb(items: Item[], incoming: ParsedItem, section: string, counts: boolean) {
	const under = sections(items);
	const rows = items.map((_, i) => i);
	const related = (a: string, b: string) => a.startsWith(b) || b.startsWith(a);
	// Samma sak under två olika rubriker är två saker, t.ex. pass under Anna och Olle.
	const order = [
		...rows.filter((i) => under[i] === section),
		...rows.filter((i) => under[i] !== section && related(under[i], section))
	];
	for (const i of order) {
		const item = items[i];
		// Det som redan är avbockat är köpt. Behövs det mer ska det bli en ny rad.
		if (item.heading || item.done !== (incoming.done ?? false)) continue;
		const name = sharedName(item.text, incoming.text);
		if (!name) continue;
		if (!isThing(item) && !isThing(incoming)) return true;
		if (!counts && item.amount === undefined && incoming.amount === undefined) return true;
		const total = sum(item, incoming);
		if (!total) continue;
		Object.assign(item, total, { text: name });
		return true;
	}
	return false;
}

/**
 * Lägger in saker i listan. Det som redan finns räknas upp i stället för att dubbleras.
 * Saker utan egen rubrik hamnar i gruppen `target`, eller före alla grupper. Utan `counts` tas
 * dubbletter bort utan att räknas, om inget antal står utskrivet. `name` är listans egen titel.
 */
export function merge(
	items: Item[],
	{ title, items: incoming }: Parsed,
	{ target = [], counts = true, name = '' }: { target?: string[]; counts?: boolean; name?: string } = {}
) {
	// Den andra listans titel behövs inte, om den inte är en grupp här eller det enda som skrevs.
	const existing = new Set(sections(items));
	const known = title && (incoming.length === 0 || existing.has(keyOf([title])));
	const root = known ? [title] : target;
	const groups: { path: string[]; items: ParsedItem[] }[] = [{ path: root, items: [] }];

	/** I en lista som heter Mat är "Mat > Grillkväll" gruppen Grillkväll, inte en grupp Mat i Mat. */
	const isList = (text: string) =>
		!existing.has(keyOf([text])) && [title, name].some((own) => own && normalize(own) === normalize(text));
	let parent = root.slice(0, 1);
	for (const item of incoming) {
		if (!item.heading) groups.at(-1)!.items.push(item);
		else if (item.level) groups.push({ path: [...parent, item.text], items: [] });
		else {
			parent = isList(item.text) ? root.slice(0, 1) : [item.text];
			groups.push({ path: isList(item.text) ? root : parent, items: [] });
		}
	}

	/** Ser till att gruppen finns, och gruppen den i sin tur ligger i. */
	function ensure(path: string[]) {
		path.forEach((text, depth) => {
			const under = sections(items);
			if (under.includes(keyOf(path.slice(0, depth + 1)))) return;
			const parent = keyOf(path.slice(0, depth));
			const end = depth ? under.findLastIndex((key) => key.startsWith(parent)) + 1 : items.length;
			items.splice(end, 0, toItem({ text, heading: true, ...(depth && { level: 1 }) }));
		});
	}

	let added = 0;
	let merged = 0;
	for (const { path, items: wanted } of groups) {
		const section = keyOf(path);
		if (wanted.length === 0) ensure(path);
		for (const item of wanted) {
			if (absorb(items, item, section, counts)) {
				merged++;
				continue;
			}
			ensure(path);
			items.splice(sections(items).lastIndexOf(section) + 1, 0, toItem(item));
			added++;
		}
	}
	return { added, merged };
}
