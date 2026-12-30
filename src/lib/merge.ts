import { isThing, sum } from './amount';
import type { Parsed, ParsedItem } from './parse';

export type Item = ParsedItem & { id: string; done: boolean; /** Ihopfälld, bara för rubriker. */ collapsed?: boolean };
export type Group = { heading?: Item; items: Item[] };

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const toItem = (item: ParsedItem): Item => ({ ...item, id: newId(), done: item.done ?? false });

const normalize = (text: string) =>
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

/** Delar upp listan efter rubrikerna. Den första gruppen är det som står utanför dem. */
export function groupsOf(items: Item[]) {
	const groups: Group[] = [{ items: [] }];
	for (const item of items) {
		if (item.heading) groups.push({ heading: item, items: [] });
		else groups.at(-1)!.items.push(item);
	}
	return groups;
}

/** Rubriken varje rad står under, tom om ingen. */
function sections(items: Item[]) {
	let current = '';
	return items.map((item) => (item.heading ? (current = normalize(item.text)) : current));
}

function absorb(items: Item[], incoming: ParsedItem, section: string, counts: boolean) {
	const under = sections(items);
	const rows = items.map((_, i) => i);
	// Samma sak under två olika rubriker är två saker, t.ex. pass under Anna och Olle.
	const order = [
		...rows.filter((i) => under[i] === section),
		...rows.filter((i) => under[i] !== section && (!under[i] || !section))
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
 * Saker utan egen rubrik hamnar under `target`, eller före alla rubriker. Utan `counts` tas
 * dubbletter bort utan att räknas, om inget antal står utskrivet.
 */
export function merge(
	items: Item[],
	{ title, items: incoming }: Parsed,
	{ target = '', counts = true }: { target?: string; counts?: boolean } = {}
) {
	const groups: { heading: string; items: ParsedItem[] }[] = [];
	const known = items.some((item) => item.heading && normalize(item.text) === normalize(title));
	// Den andra listans titel behövs inte, om den inte är en rubrik här eller det enda som skrevs.
	groups.push({ heading: known || incoming.length === 0 ? title : target, items: [] });
	for (const item of incoming) {
		if (item.heading) groups.push({ heading: item.text, items: [] });
		else groups.at(-1)!.items.push(item);
	}

	let added = 0;
	let merged = 0;
	for (const group of groups) {
		const section = normalize(group.heading);
		const ensureHeading = () => {
			if (section && !sections(items).includes(section)) {
				items.push(toItem({ text: group.heading, heading: true }));
			}
		};
		if (group.items.length === 0 && group.heading !== target) ensureHeading();
		for (const item of group.items) {
			if (absorb(items, item, section, counts)) {
				merged++;
				continue;
			}
			ensureHeading();
			items.splice(sections(items).lastIndexOf(section) + 1, 0, toItem(item));
			added++;
		}
	}
	return { added, merged };
}
