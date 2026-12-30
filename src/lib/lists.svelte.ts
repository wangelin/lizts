import { parse, type ParsedItem } from './parse';

export type Item = ParsedItem & { id: string; done: boolean };
export type List = { id: string; title: string; created: number; source: string; items: Item[] };

const KEY = 'lizts';

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const toItems = (parsed: ParsedItem[]): Item[] =>
	parsed.map((item) => ({ ...item, id: newId(), done: item.done ?? false }));

function read(): List[] {
	try {
		const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		return Array.isArray(data) ? data.filter((list) => list?.id && Array.isArray(list.items)) : [];
	} catch {
		return [];
	}
}

class Lists {
	all = $state<List[]>(read());
	/** Senast raderade listan, så att det går att ångra. */
	removed = $state<{ list: List; index: number }>();
	/** Sant om webbläsaren vägrar spara, t.ex. när lagringen är full eller avstängd. */
	failed = $state(false);

	constructor() {
		// Håll flera öppna flikar i takt.
		window.addEventListener('storage', (event) => {
			if (event.key === KEY || event.key === null) this.all = read();
		});
	}

	save() {
		try {
			localStorage.setItem(KEY, JSON.stringify(this.all));
			this.failed = false;
		} catch {
			this.failed = true;
		}
	}

	find(id: string) {
		return this.all.find((list) => list.id === id);
	}

	/** Skapar en lista av texten och ger dess id, eller undefined om texten var tom. */
	create(source: string) {
		const { title, items } = parse(source);
		if (items.length === 0) return;
		const now = new Date();
		const date = now.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' });
		const id = newId();
		this.all.unshift({
			id,
			title: title || `Lista ${date}`,
			created: now.getTime(),
			source: source.trim(),
			items: toItems(items)
		});
		this.save();
		return id;
	}

	add(list: List, text: string) {
		const { title, items } = parse(text);
		// Det finns redan en titel, så en ny blir mellanrubrik. "Handla" är ofta bara gissat.
		if (title && title !== 'Handla') items.unshift({ text: title, heading: true });
		list.items.push(...toItems(items));
		this.save();
		return items.length > 0;
	}

	remove(list: List) {
		const index = this.all.findIndex((other) => other.id === list.id);
		if (index < 0) return;
		this.removed = { list: this.all[index], index };
		this.all.splice(index, 1);
		this.save();
	}

	undoRemove() {
		if (!this.removed) return;
		this.all.splice(this.removed.index, 0, this.removed.list);
		this.removed = undefined;
		this.save();
	}
}

export const lists = new Lists();

export function progress(list: List) {
	const items = list.items.filter((item) => !item.heading);
	return { done: items.filter((item) => item.done).length, total: items.length };
}
