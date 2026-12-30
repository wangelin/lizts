import { isThing, label, step } from './amount';
import { groupsOf, merge, newId, toItem, type Item } from './merge';
import type { Linked } from './link';
import { named, parse, type ParsedItem } from './parse';

export type List = {
	id: string;
	title: string;
	created: number;
	source: string;
	items: Item[];
	/** Om antal går att ändra. Bestäms av innehållet tills det valts i listan. */
	counts?: boolean;
	/** Innehållet i länken som listan kom från, så att samma länk inte ger flera kopior. */
	origin?: string;
};

const KEY = 'lizts';

function read(): List[] {
	try {
		const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		if (!Array.isArray(data)) return [];
		const lists: List[] = data.filter((list) => list?.id && Array.isArray(list.items));
		for (const list of lists) {
			// Listor från före antalen fanns har dem kvar i texten.
			for (const item of list.items) {
				if (!item.heading && item.amount === undefined) Object.assign(item, named(item.text));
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
		this.persist();
	}

	private persist() {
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
		merge(items, parsed, { counts: countsItems(parsed) });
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

	/** Sparar en egen kopia av en lista från en länk och ger dess id. */
	receive(origin: string, { id: sender, title, items }: Linked) {
		const existing = this.find(sender) ?? this.all.find((list) => list.origin === origin);
		if (existing) return existing.id;
		const id = newId();
		this.all.unshift({
			id,
			title,
			created: Date.now(),
			source: '',
			items: items.map((item) => ({ ...item, id: newId() })),
			origin
		});
		this.save();
		return id;
	}

	add(list: List, text: string, group?: Item) {
		const parsed = parse(text);
		if (parsed.items.length === 0 && !parsed.title) return false;
		const before = this.snapshot(list);
		const { added, merged } = merge(list.items, parsed, {
			target: group?.text,
			counts: countsItems(list)
		});
		this.reveal(list, before.items);
		if (added + merged > 1) list.source = `${list.source}\n\n${text.trim()}`.trim();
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
		// Listan ska inte byta utseende för att det sista antalet blev ett.
		list.counts = true;
		Object.assign(item, next);
		this.save();
	}

	/** Tar emot det som skrivits i ett fält, t.ex. "2 mjölk". */
	rename(list: List, item: Item, text: string) {
		if (!text.trim()) return this.removeItem(list, item);
		Object.assign(item, item.heading ? { text: text.trim().replace(/:$/, '') } : named(text));
		this.save();
	}

	removeItem(list: List, item: Item) {
		const before = this.snapshot(list);
		const { text } = item;
		if (item.heading) {
			// Sakerna i gruppen blir kvar, utanför grupperna.
			const [top, ...groups] = groupsOf(list.items);
			const loose = groups.find((group) => group.heading!.id === item.id)?.items ?? [];
			const rest = groups.filter((group) => group.heading!.id !== item.id);
			list.items = [...top.items, ...loose, ...rest.flatMap((g) => [g.heading!, ...g.items])];
		} else {
			list.items = list.items.filter((other) => other.id !== item.id);
		}
		this.save();
		this.undo = { ...before, message: `${text} är borttagen.` };
	}

	addGroup(list: List) {
		const group = toItem({ text: 'Ny grupp', heading: true });
		list.items.push(group);
		this.save();
		return group.id;
	}

	/** Flyttar saken sist i gruppen. Tomt id betyder utanför grupperna. */
	move(list: List, item: Item, groupId: string) {
		const groups = groupsOf(list.items.filter((other) => other.id !== item.id));
		(groups.find((group) => group.heading?.id === groupId) ?? groups[0]).items.push(item);
		list.items = groups.flatMap(({ heading, items }) => (heading ? [heading, ...items] : items));
		this.save();
	}

	toggleCounts(list: List) {
		list.counts = !countsItems(list);
		this.save();
	}

	toggle(heading: Item) {
		heading.collapsed = !heading.collapsed;
		this.persist();
	}

	setAll(list: List, done: boolean) {
		const before = this.snapshot(list);
		for (const item of list.items) if (!item.heading) item.done = done;
		this.save();
		this.undo = { ...before, message: done ? 'Alla är markerade.' : 'Alla är avmarkerade.' };
	}

	/** Fäller ut grupper där något lagts till, så att det inte försvinner ur sikte. */
	private reveal(list: List, before: Item[]) {
		const old = new Map(before.map((item) => [item.id, label(item)]));
		for (const { heading, items } of groupsOf(list.items)) {
			if (heading?.collapsed && items.some((item) => old.get(item.id) !== label(item))) {
				heading.collapsed = false;
			}
		}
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

/** Ser listan ut som saker, och inte sådant man ska göra eller komma ihåg? */
export function countsItems(list: { title: string; items: ParsedItem[]; counts?: boolean }) {
	if (list.counts !== undefined) return list.counts;
	const items = list.items.filter((item) => !item.heading);
	return (
		/handla|inköp|köpa|shopping/i.test(list.title) ||
		items.some((item) => item.amount !== undefined) ||
		items.filter(isThing).length * 2 > items.length
	);
}

export function progress(list: { items: Item[] }) {
	const items = list.items.filter((item) => !item.heading);
	return { done: items.filter((item) => item.done).length, total: items.length };
}
