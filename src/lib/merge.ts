import { sum, TASK_VERB } from './amount';
import type { Parsed, ParsedItem } from './parse';

export type Item = ParsedItem & { id: string; done: boolean };

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const toItem = (item: ParsedItem): Item => ({ ...item, id: newId(), done: item.done ?? false });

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

/** Rubriken varje rad står under, tom om ingen. */
function sections(items: Item[]) {
	let current = '';
	return items.map((item) => (item.heading ? (current = normalize(item.text)) : current));
}

function absorb(items: Item[], incoming: ParsedItem, section: string) {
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
		if (TASK_VERB.test(item.text)) return true;
		const total = sum(item, incoming);
		if (!total) continue;
		Object.assign(item, total, { text: name });
		return true;
	}
	return false;
}

/** Lägger in saker i listan. Det som redan finns räknas upp i stället för att dubbleras. */
export function merge(items: Item[], { title, items: incoming }: Parsed) {
	const groups: { heading: string; items: ParsedItem[] }[] = [];
	const known = items.some((item) => item.heading && normalize(item.text) === normalize(title));
	// Den andra listans titel behövs inte, om den inte är en rubrik här eller det enda som skrevs.
	groups.push({ heading: known || incoming.length === 0 ? title : '', items: [] });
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
		if (group.items.length === 0) ensureHeading();
		for (const item of group.items) {
			if (absorb(items, item, section)) {
				merged++;
				continue;
			}
			ensureHeading();
			const end = section ? sections(items).lastIndexOf(section) + 1 : items.length;
			items.splice(end, 0, toItem(item));
			added++;
		}
	}
	return { added, merged };
}
