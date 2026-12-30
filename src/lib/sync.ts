import { blockOf, tidy } from './groups';
import { normalize, sections, type Item } from './merge';

/*
 * Två personer kan ändra i varsin kopia av samma lista och skicka den fram och tillbaka som länk.
 * Allt har därför ett fast id och en tid för senaste ändringen, i sekunder. När kopiorna möts vinner
 * det senaste, sak för sak. Borttagna saker lämnar en tid efter sig, annars skulle de komma tillbaka.
 */
export type Synced = {
	id: string;
	title: string;
	titleAt?: number;
	created: number;
	items: Item[];
	orderAt?: number;
	/** Id på borttagna saker och när de togs bort. */
	gone?: Record<string, number>;
};

export type List = Synced & {
	source: string;
	/** Om antal går att ändra. Bestäms av innehållet tills det valts i listan. */
	counts?: boolean;
	/** Avtryck av listan som den såg ut hos den andra senast. Saknas om den aldrig delats. */
	sent?: string;
};

const MONTH = 30 * 24 * 3600;

const moreOf = ({ amount, unit, level }: Item) => JSON.stringify([amount ?? null, unit ?? null, level ?? 0]);
const contentOf = (item: Item) => item.text + moreOf(item);

const moreTime = (item: Item) => item.moreAt ?? item.at;
/** När något av innehållet ändrades senast. */
const timeOf = (item: Item) => Math.max(item.at ?? 0, item.moreAt ?? 0);

/** Kort avtryck av det som syns, för att veta om två kopior är lika. */
export function printOf({ title, items }: Pick<Synced, 'title' | 'items'>) {
	const seen = JSON.stringify([title, items.map((item) => [item.id, contentOf(item), item.done])]);
	let hash = 5381;
	for (let i = 0; i < seen.length; i++) hash = (Math.imul(hash, 33) ^ seen.charCodeAt(i)) >>> 0;
	return `${seen.length}.${hash.toString(36)}`;
}

/** Sätter tider på det som ändrats i listan sedan `before`. */
export function stamp(before: Synced, list: List, now: number) {
	// Alltid senare än förra tiden, även om den andras klocka går före.
	const after = (...times: (number | undefined)[]) => Math.max(now, ...times.map((time = 0) => time + 1));
	const old = new Map(before.items.map((item) => [item.id, item]));
	const kept = new Set(list.items.map((item) => item.id));

	if (list.title !== before.title) list.titleAt = after(before.titleAt);

	const order = list.items.map((item) => item.id);
	const oldOrder = before.items.map((item) => item.id).filter((id) => kept.has(id));
	if (order.join() !== oldOrder.join()) list.orderAt = after(before.orderAt);

	for (const item of list.items) {
		const previous = old.get(item.id);
		if (!previous) {
			item.at = after(timeOf(item), list.gone?.[item.id]);
			item.moreAt = undefined;
			if (list.gone) delete list.gone[item.id];
			continue;
		}
		// Namn och antal har varsin tid, så att en kan ändra namnet medan den andra ändrar antalet.
		const times = {
			at: item.text === previous.text ? previous.at : after(previous.at),
			moreAt:
				moreOf(item) !== moreOf(previous)
					? after(moreTime(previous))
					: item.text === previous.text
						? previous.moreAt
						: (moreTime(previous) ?? 0),
			doneAt: item.done === previous.done ? previous.doneAt : after(previous.doneAt)
		};
		for (const key of ['at', 'moreAt', 'doneAt'] as const) if (item[key] !== times[key]) item[key] = times[key];
	}

	// Har ingen annan sett listan behövs inga spår av det som tagits bort.
	if (list.sent === undefined) return;
	for (const item of before.items) {
		if (!kept.has(item.id)) (list.gone ??= {})[item.id] = after(timeOf(item));
	}
	for (const [id, time] of Object.entries(list.gone ?? {})) {
		if (time < now - MONTH) delete list.gone![id];
	}
}

/** Den senaste av två. Vid samma tid avgör innehållet, så att båda sidor väljer lika. */
const latest = <T>(a: T, b: T, time: (value: T) => number | undefined, content: (value: T) => string) => {
	const difference = (time(a) ?? 0) - (time(b) ?? 0);
	return difference > 0 || (difference === 0 && content(a) >= content(b)) ? a : b;
};

function join(a: Item, b: Item): Item {
	const { text, at } = latest(a, b, (item) => item.at, (item) => item.text);
	const more = latest(a, b, moreTime, moreOf);
	const { done, doneAt } = latest(a, b, (item) => item.doneAt, (item) => String(item.done));
	const { amount, unit, level } = more;
	const moreAt = moreTime(more) ?? 0;
	return { ...a, text, at, amount, unit, level, moreAt: moreAt === (at ?? 0) ? undefined : moreAt, done, doneAt };
}

/** Lägger in `item` där den stod i `order`, efter närmaste grannen som finns kvar. */
function insert(items: Item[], item: Item, order: Item[]) {
	const places = new Map(items.map((other, i) => [other.id, i]));
	let i = order.findIndex((other) => other.id === item.id) - 1;
	while (i >= 0 && !places.has(order[i].id)) i--;
	const previous = i < 0 ? -1 : places.get(order[i].id)!;
	if (!item.heading) return items.splice(previous + 1, 0, item);
	// En grupp får inte hamna mitt i en annan och ta över det som står efter.
	const next = items.findIndex(
		(other, at) => at > previous && other.heading && (other.level ?? 0) <= (item.level ?? 0)
	);
	items.splice(next < 0 ? items.length : next, 0, item);
}

/** Flyttar allt i gruppen `drop` till gruppen `keep` och tar bort rubriken. */
function joinGroups(items: Item[], keep: Item, drop: Item) {
	const [, ...moving] = blockOf(items, drop.id);
	const firstSub = moving.findIndex((item) => item.heading);
	const own = firstSub < 0 ? moving : moving.slice(0, firstSub);
	const rest = items.filter((item) => item !== drop && !moving.includes(item));

	const start = rest.indexOf(keep) + 1;
	const next = rest.findIndex((item, i) => i >= start && item.heading);
	const end = next < 0 ? rest.length : next;
	const blockEnd = rest.indexOf(keep) + blockOf(rest, keep.id).length;
	return [
		...rest.slice(0, end),
		...own,
		...rest.slice(end, blockEnd),
		...moving.slice(own.length),
		...rest.slice(blockEnd)
	];
}

/** Har båda skrivit upp samma sak eller gjort samma grupp på varsitt håll räcker det med en. */
function joinTwins(items: Item[], mine: Set<string>, theirs: Set<string>, gone: Record<string, number>) {
	/** 1 om bara jag har den, 2 om bara den andra har den, annars 0. */
	const owner = ({ id }: Item) => (theirs.has(id) ? 0 : 1) + (mine.has(id) ? 0 : 2);
	const isTwin = (a: Item, b: Item) =>
		owner(a) + owner(b) === 3 &&
		owner(a) !== 0 &&
		owner(b) !== 0 &&
		!a.heading === !b.heading &&
		!a.done &&
		!b.done &&
		a.unit === b.unit &&
		normalize(a.text) === normalize(b.text);

	for (let i = 0; i < items.length; i++) {
		const under = sections(items);
		const j = items.findIndex((item, k) => k > i && under[k] === under[i] && isTwin(items[i], item));
		if (j < 0) continue;
		const [keep, drop] = items[i].id < items[j].id ? [items[i], items[j]] : [items[j], items[i]];
		const at = Math.max(timeOf(keep), timeOf(drop)) + 1;
		gone[drop.id] = at;
		if (keep.heading) {
			items = joinGroups(items, keep, drop);
		} else {
			const more = (drop.amount ?? 1) > (keep.amount ?? 1) ? { amount: drop.amount } : {};
			const joined = { ...keep, ...more, at, moreAt: undefined };
			items = items.filter((item) => item !== drop).map((item) => (item === keep ? joined : item));
		}
		// Listan har ändrats, så börja om. Varje varv blir den kortare.
		i = -1;
	}
	return items;
}

/** Slår ihop två kopior av samma lista. Resultatet blir detsamma åt båda hållen. */
export function sync(mine: Synced, theirs: Synced): Synced {
	const gone = { ...mine.gone };
	for (const [id, time] of Object.entries(theirs.gone ?? {})) gone[id] = Math.max(time, gone[id] ?? 0);

	const [a, b] = [mine, theirs].map((list) => new Map(list.items.map((item) => [item.id, item])));
	const alive = new Map<string, Item>();
	for (const id of new Set([...a.keys(), ...b.keys()])) {
		const [x, y] = [a.get(id), b.get(id)];
		const item = x && y ? join(x, y) : (x ?? y)!;
		if (id in gone && gone[id] >= timeOf(item)) continue;
		delete gone[id];
		alive.set(id, item);
	}

	const ids = (items: Item[]) => items.map((item) => item.id).join();
	const base = latest(mine, theirs, (list) => list.orderAt, (list) => ids(list.items));
	const other = base === mine ? theirs : mine;
	const pick = (list: Synced) => list.items.flatMap((item) => alive.get(item.id) ?? []);
	let items = pick(base);
	const placed = new Set(items.map((item) => item.id));
	for (const item of pick(other)) if (!placed.has(item.id)) insert(items, item, other.items);
	items = tidy(joinTwins(items, new Set(a.keys()), new Set(b.keys()), gone));

	const named = latest(mine, theirs, (list) => list.titleAt, (list) => list.title);
	const same = ids(items) === ids(base.items);
	return {
		id: mine.id,
		created: mine.created,
		title: named.title,
		titleAt: named.titleAt,
		items,
		orderAt: same ? base.orderAt : Math.max(mine.orderAt ?? 0, theirs.orderAt ?? 0) + 1,
		gone
	};
}

/** Vad som blev annorlunda, t.ex. "2 nya, 1 avbockad". Tomt om inget ändrades. */
export function describe(before: Synced, after: Synced) {
	if (printOf(before) === printOf(after)) return '';
	const things = (list: Synced) => list.items.filter((item) => !item.heading);
	const old = new Map(things(before).map((item) => [item.id, item]));
	const now = new Map(things(after).map((item) => [item.id, item]));
	const both = [...now.values()].flatMap((item) => {
		const previous = old.get(item.id);
		return previous ? [[previous, item]] : [];
	});
	const parts: [number, string, string][] = [
		[now.size - both.length, 'ny', 'nya'],
		[both.filter(([a, b]) => !a.done && b.done).length, 'avbockad', 'avbockade'],
		[both.filter(([a, b]) => a.done && !b.done).length, 'avmarkerad', 'avmarkerade'],
		[both.filter(([a, b]) => contentOf(a) !== contentOf(b)).length, 'ändrad', 'ändrade'],
		[old.size - both.length, 'borttagen', 'borttagna']
	];
	const said = parts.filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
	return said.join(', ') || 'ny ordning eller nya namn';
}
