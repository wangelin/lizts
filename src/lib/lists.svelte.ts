import { splitAmount, step, TASK_VERB } from './amount';
import { merge, newId, type Item } from './merge';
import { named, parse } from './parse';

export type List = { id: string; title: string; created: number; source: string; items: Item[] };

const KEY = 'lizts';

function read(): List[] {
	try {
		const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		if (!Array.isArray(data)) return [];
		const lists: List[] = data.filter((list) => list?.id && Array.isArray(list.items));
		for (const list of lists) {
			// Listor från före antalen fanns har dem kvar i texten.
			for (const item of list.items) {
				if (!item.heading && item.amount === undefined) Object.assign(item, splitAmount(item.text));
			}
		}
		return lists;
	} catch {
		return [];
	}
}

class Lists {
	all = $state<List[]>(read());
	/** Senast raderade listan, så att det går att ångra. */
	removed = $state<{ list: List; index: number }>();
	/** Senaste ändringen i en lista, så att den går att ångra. */
	undo = $state<{ id: string; message: string; items: Item[]; source: string }>();
	/** Sant om webbläsaren vägrar spara, t.ex. när lagringen är full eller avstängd. */
	failed = $state(false);

	constructor() {
		// Håll flera öppna flikar i takt.
		window.addEventListener('storage', (event) => {
			if (event.key === KEY || event.key === null) this.all = read();
		});
	}

	save() {
		this.undo = undefined;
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
		const parsed = parse(source);
		if (parsed.items.length === 0) return;
		const items: Item[] = [];
		merge(items, parsed);
		const now = new Date();
		const date = now.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' });
		const id = newId();
		this.all.unshift({
			id,
			title: parsed.title || `Lista ${date}`,
			created: now.getTime(),
			source: source.trim(),
			items
		});
		this.save();
		return id;
	}

	add(list: List, text: string) {
		const parsed = parse(text);
		if (parsed.items.length === 0 && !parsed.title) return false;
		const before = this.snapshot(list);
		const { added, merged } = merge(list.items, parsed);
		if (added + merged > 1) list.source += `\n\n${text.trim()}`;
		this.save();
		if (merged || added > 1) {
			const parts = [added && `${added} ${added === 1 ? 'ny' : 'nya'}`, merged && `${merged} fanns redan`];
			this.undo = { ...before, message: `${parts.filter(Boolean).join(', ')}.` };
		}
		return true;
	}

	/** Ändrar antalet ett steg. Går det inte att minska mer försvinner saken. */
	step(list: List, item: Item, direction: 1 | -1) {
		const next = step(item, direction);
		if (!next) return this.removeItem(list, item);
		Object.assign(item, next);
		this.save();
	}

	/** Tar emot det som skrivits i ett fält, t.ex. "2 mjölk". */
	rename(list: List, item: Item, text: string) {
		if (!text.trim()) return this.removeItem(list, item);
		Object.assign(item, item.heading ? { text: text.trim() } : named(text));
		this.save();
	}

	removeItem(list: List, item: Item) {
		const before = this.snapshot(list);
		list.items = list.items.filter((other) => other.id !== item.id);
		this.save();
		this.undo = { ...before, message: `${item.text} är borttagen.` };
	}

	undoChange() {
		const list = this.undo && this.find(this.undo.id);
		if (!list) return;
		list.items = this.undo!.items;
		list.source = this.undo!.source;
		this.save();
	}

	private snapshot(list: List) {
		return { id: list.id, items: $state.snapshot(list.items) as Item[], source: list.source };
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

/** Sysslor som "ring mormor" har inget antal att ändra. */
export const countable = (item: Item) => !item.heading && !TASK_VERB.test(item.text);

export function progress(list: List) {
	const items = list.items.filter((item) => !item.heading);
	return { done: items.filter((item) => item.done).length, total: items.length };
}
