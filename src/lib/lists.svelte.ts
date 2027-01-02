import { isThing, label, step } from './amount';
import { allItems, blockOf, dissolve, dropTargets, groupsOf, pathOf, reorder, toggleLevel, type Group } from './groups';
import { merge, newId, toItem, type Item } from './merge';
import { named, parse, type ParsedItem } from './parse';
import { sortForStore } from './sort';
import { describe, printOf, stamp, sync, type List, type Synced } from './sync';

export type { List };

const KEY = 'lizts';
/** Id på den påbörjade listan, i sessionStorage så att sidan går att ladda om innan något skrivits. */
const DRAFT = 'lizts-draft';
/** Inställningar som gäller alla listor i den här telefonen. */
const SETTINGS = { hideDone: 'lizts-hide-done', doneLast: 'lizts-done-last', foldDone: 'lizts-fold-done' };
type Setting = keyof typeof SETTINGS;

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

function readSetting(name: Setting) {
	try {
		return localStorage.getItem(SETTINGS[name]) === '1';
	} catch {
		return false;
	}
}

/** Namnet på en lista som inte fått något eget. */
export const defaultTitle = (created: number) =>
	`Lista ${new Date(created).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })}`;

function emptyList(id = newId() + newId()): List {
	const created = Date.now();
	return { id, title: defaultTitle(created), created, source: '', items: [] };
}

const isUntouched = (list: List) =>
	!list.items.length && !list.source && list.sent === undefined && list.title === defaultTitle(list.created);

function readDraft() {
	try {
		return sessionStorage.getItem(DRAFT) ?? undefined;
	} catch {
		return;
	}
}

class Lists {
	all = $state<List[]>(read());
	/** Senast raderade listan, så att det går att ångra. */
	removed = $state<{ list: List; index: number }>();
	/** Senaste ändringen i en lista, så att den går att ångra. */
	undo = $state<{ id: string; message: string; items?: Item[]; title?: string; source?: string; stays?: boolean }>();
	/** Sant om webbläsaren vägrar spara, t.ex. när lagringen är full eller avstängd. */
	failed = $state(false);
	/** Hur det avbockade visas. Gäller alla listor, så att det inte behöver väljas för varje nytt sms. */
	hideDone = $state(readSetting('hideDone'));
	doneLast = $state(readSetting('doneLast'));
	foldDone = $state(readSetting('foldDone'));
	/** Id på den senaste listan som började tom. Den sparas inte förrän något ändrats i den. */
	private draft = $state(readDraft());
	/** Id på en nyss skapad tom lista, vars namn ska markeras när den öppnas. */
	fresh?: string;
	private asked = false;
	/** Listorna som de såg ut när de sparades senast, för att se vad som ändrats. */
	private saved = this.copies();

	constructor() {
		if (this.draft && !this.find(this.draft)) this.all.unshift(emptyList(this.draft));
		// Håll flera öppna flikar i takt.
		window.addEventListener('storage', (event) => {
			if (event.key !== KEY && event.key !== null) return;
			const draft = this.all.filter((list) => this.isDraft(list));
			this.all = [...draft, ...read()];
			this.saved = this.copies();
		});
	}

	/** Är listan påbörjad men fortfarande orörd? Då finns den bara så länge sidan är öppen. */
	isDraft(list: List) {
		return list.id === this.draft && isUntouched(list);
	}

	/** Alla listor utom en påbörjad som inget hänt med. */
	get kept() {
		return this.all.filter((list) => !this.isDraft(list));
	}

	save() {
		this.undo = undefined;
		this.persist();
	}

	private copies() {
		return new Map(($state.snapshot(this.all) as List[]).map((list) => [list.id, list]));
	}

	/** Ber webbläsaren att inte rensa listorna av sig själv. Den får säga nej, och då finns kopian. */
	private protect() {
		if (this.asked || !this.kept.length) return;
		this.asked = true;
		navigator.storage?.persist?.().catch(() => {});
	}

	private persist() {
		const now = Math.floor(Date.now() / 1000);
		for (const list of this.all) {
			const before = this.saved.get(list.id);
			if (before) stamp(before, list, now);
		}
		this.saved = this.copies();
		this.protect();
		try {
			localStorage.setItem(KEY, JSON.stringify(this.kept));
			this.failed = false;
		} catch {
			this.failed = true;
		}
	}

	toggleSetting(name: Setting) {
		this[name] = !this[name];
		try {
			localStorage.setItem(SETTINGS[name], this[name] ? '1' : '0');
		} catch {
			// Då gäller valet tills sidan stängs.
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
		const list = emptyList();
		this.all.unshift({ ...list, title: parsed.title || list.title, source: source.trim(), items });
		this.save();
		return list.id;
	}

	/** Börjar på en tom lista att fylla på för hand. */
	createEmpty() {
		const list = emptyList();
		this.all = [list, ...this.kept];
		this.draft = this.fresh = list.id;
		this.undo = undefined;
		try {
			sessionStorage.setItem(DRAFT, list.id);
		} catch {
			// Då försvinner den om sidan laddas om.
		}
		return list.id;
	}

	/** Tar emot en lista från en länk: ny första gången, sedan kompletteras den som finns. */
	receive(linked: Synced) {
		// Egna länkar av det första slaget, som bara blev kopior.
		const own = this.find(linked.id.replace(/-kopia$/, ''));
		if (own && own.id !== linked.id) return own.id;

		const { id } = linked;
		const sent = printOf(linked);
		const existing = this.find(id);
		let message = 'Listan är sparad. Skicka tillbaka den som länk när du ändrat något.';
		if (existing) {
			const before = $state.snapshot(existing) as List;
			const collapsed = new Set(before.items.filter((item) => item.collapsed).map((item) => item.id));
			const merged = sync(before, linked);
			merged.items = merged.items.map((item) => ({ ...item, collapsed: collapsed.has(item.id) || undefined }));
			Object.assign(existing, merged, { sent });
			this.reveal(existing, before.items);
			const changes = describe(before, merged);
			message = changes ? `Uppdaterad: ${changes}.` : 'Inget nytt i länken.';
		} else {
			this.all.unshift({ ...linked, source: '', sent });
		}
		// Tiderna kommer från den som gjorde ändringarna och ska inte sättas om här.
		this.saved.set(id, $state.snapshot(this.find(id)!) as List);
		this.save();
		this.undo = { id, message };
		return id;
	}

	/** Lägger tillbaka listor från en säkerhetskopia. Det som är nyare här behålls. */
	restore(backup: List[]) {
		for (const list of backup) {
			const existing = this.find(list.id);
			if (existing) Object.assign(existing, sync($state.snapshot(existing) as List, list));
			else this.all.push(list);
			this.saved.set(list.id, $state.snapshot(this.find(list.id)!) as List);
		}
		this.all.sort((a, b) => b.created - a.created);
		this.save();
	}

	/** Gör listan redo att skickas som länk och ger det som ska in i den. */
	forLink(list: List) {
		if (list.sent === undefined) {
			// Ingen annan har sett listan, så långa id från äldre versioner kan bytas mot korta.
			for (const item of list.items) if (item.id.length > 8) item.id = newId();
			list.sent = '';
			this.saved.set(list.id, $state.snapshot(list) as List);
			this.save();
		}
		return $state.snapshot(list) as List;
	}

	markSent(list: List, sent: List) {
		list.sent = printOf(sent);
		this.persist();
	}

	add(list: List, text: string, group?: Item) {
		const parsed = parse(text);
		if (parsed.items.length === 0 && !parsed.title) return false;
		const before = this.snapshot(list);
		const empty = !list.items.length;
		// En tom lista utan eget namn tar över namnet på det som klistras in, precis som en ny.
		const unnamed = empty && parsed.items.length > 0 && list.title === defaultTitle(list.created);
		const { added, merged } = merge(list.items, parsed, {
			target: group && pathOf(list.items, group.id).map((heading) => heading.text),
			counts: countsItems(empty ? { ...list, items: parsed.items } : list),
			name: unnamed ? undefined : list.title
		});
		if (unnamed && parsed.title) list.title = parsed.title;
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

	/** Tar bort en sak. Tas en grupp bort blir innehållet kvar. */
	removeItem(list: List, item: Item) {
		const items = item.heading
			? dissolve(list.items, item.id)
			: list.items.filter((other) => other.id !== item.id);
		this.replace(list, items, `${item.text} är borttagen.`);
	}

	addGroup(list: List) {
		const group = toItem({ text: 'Ny grupp', heading: true });
		list.items.push(group);
		this.save();
		return group.id;
	}

	/** Flyttar rader till före `before`, eller sist. Ger false om det inte blev någon skillnad. */
	move(list: List, ids: string[], before?: string) {
		return this.arrange(list, ids, reorder(list.items, ids, before));
	}

	/** Flyttar ett steg upp eller ner. Grupper hoppar över hela grupper. */
	nudge(list: List, ids: string[], direction: 1 | -1) {
		const first = list.items.find((item) => ids.includes(item.id))!;
		const targets = dropTargets(list.items, first).filter((id) => !id || !ids.includes(id));
		const place = (id?: string) => list.items.findIndex((item) => item.id === id);
		const now = targets.filter((id) => id && place(id) < place(first.id)).length;
		const next = now + direction;
		if (next >= 0 && next < targets.length) this.move(list, ids, targets[next]);
	}

	/** Flyttar rader sist i en grupp. Tomt id betyder utanför grupperna. */
	moveToGroup(list: List, ids: string[], groupId: string) {
		const headings = list.items.filter((item) => item.heading);
		const next = headings[headings.findIndex((heading) => heading.id === groupId) + 1];
		return this.move(list, ids, next?.id);
	}

	moveToNewGroup(list: List, ids: string[]) {
		const group = toItem({ text: 'Ny grupp', heading: true });
		this.arrange(list, ids, reorder([...list.items, group], ids));
		return group.id;
	}

	private arrange(list: List, ids: string[], items: Item[]) {
		if (items.every((item, i) => item.id === list.items[i]?.id)) return false;
		const first = list.items.find((item) => ids.includes(item.id))!;
		const one = first.heading || ids.length === 1;
		this.replace(list, items, one ? `${first.text} är flyttad.` : `${ids.length} saker är flyttade.`);
		return true;
	}

	/** Gör en grupp till undergrupp till den ovanför, eller tvärtom. */
	toggleLevel(list: List, heading: Item) {
		const items = toggleLevel(list.items, heading.id);
		const [parent, sub] = pathOf(items, heading.id);
		const message = sub ? `${sub.text} ligger nu under ${parent.text}.` : `${parent.text} är nu en egen grupp.`;
		this.replace(list, items, message);
	}

	private replace(list: List, items: Item[], message: string) {
		const before = this.snapshot(list);
		list.items = items;
		this.save();
		this.undo = { ...before, message };
	}

	removeItems(list: List, ids: string[]) {
		const only = ids.length === 1 && list.items.find((item) => item.id === ids[0]);
		if (only) return this.removeItem(list, only);
		const rest = list.items.filter((item) => !ids.includes(item.id));
		this.replace(list, rest, `${ids.length} saker är borttagna.`);
	}

	toggleCounts(list: List) {
		list.counts = !countsItems(list);
		this.save();
	}

	toggle(heading: Item) {
		heading.collapsed = !heading.collapsed;
		this.persist();
	}

	/** Lägger varorna i butikens ordning. Rutan ligger kvar, för det tar en stund att se om det blev bra. */
	sort(list: List) {
		const before = this.snapshot(list);
		const { items, unknown } = sortForStore(before.items);
		this.replace(list, items, '');
		const rest = unknown === 1 ? 'En sak känns inte igen och ligger överst.' : `${unknown} saker känns inte igen och ligger överst.`;
		this.undo = { ...before, message: `Sorterad efter butiken.${unknown ? ` ${rest}` : ''}`, stays: true };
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
		const open = (group: Group) => {
			if (group.heading && allItems(group).some((item) => old.get(item.id) !== label(item))) {
				group.heading.collapsed = false;
			}
			group.subgroups.forEach(open);
		};
		groupsOf(list.items).forEach(open);
	}

	undoChange() {
		const list = this.undo && this.find(this.undo.id);
		if (!list || !this.undo?.items) return;
		list.items = this.undo.items;
		list.title = this.undo.title ?? list.title;
		list.source = this.undo.source ?? '';
		this.save();
	}

	private snapshot(list: List) {
		return { id: list.id, items: $state.snapshot(list.items) as Item[], title: list.title, source: list.source };
	}

	remove(list: List) {
		const index = this.all.findIndex((other) => other.id === list.id);
		if (index < 0) return;
		if (!this.isDraft(list)) this.removed = { list: this.all[index], index };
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

/** Har listan ändrats sedan den andra såg den? */
export const isUnsent = (list: List) => list.sent !== undefined && list.sent !== printOf(list);

export function progress(list: { items: Item[] }) {
	const items = list.items.filter((item) => !item.heading);
	return { done: items.filter((item) => item.done).length, total: items.length };
}
