import type { Item } from './merge';

/*
 * Listan är platt: en rubrik äger allt fram till nästa rubrik på samma eller högre nivå.
 * Rubriker med `level: 1` är undergrupper till närmaste rubrik ovanför utan nivå.
 */
export type Group = { heading?: Item; items: Item[]; subgroups: Group[] };

/** Den första gruppen är det som står utanför grupperna. */
export function groupsOf(items: Item[]) {
	const groups: Group[] = [{ items: [], subgroups: [] }];
	let current = groups[0];
	for (const item of items) {
		if (!item.heading) {
			current.items.push(item);
			continue;
		}
		current = { heading: item, items: [], subgroups: [] };
		if (item.level && groups.length > 1) groups.at(-1)!.subgroups.push(current);
		else groups.push(current);
	}
	return groups;
}

export const allItems = (group: Group): Item[] => [
	...group.items,
	...group.subgroups.flatMap(allItems)
];

/** Raden och allt den äger, alltså bara raden själv om den inte är en rubrik. */
export function blockOf(items: Item[], id: string) {
	const start = items.findIndex((item) => item.id === id);
	const { heading, level = 0 } = items[start];
	if (!heading) return [items[start]];
	const end = items.findIndex((item, i) => i > start && item.heading && (item.level ?? 0) <= level);
	return items.slice(start, end < 0 ? undefined : end);
}

/** Rubrikerna som raden står under, ytterst först. För en rubrik ingår den själv. */
export function pathOf(items: Item[], id: string) {
	let path: Item[] = [];
	for (const item of items) {
		if (item.heading) path = item.level ? [...path.slice(0, 1), item] : [item];
		if (item.id === id) break;
	}
	return path;
}

/** Den första rubriken kan inte vara en undergrupp, för då finns inget att ligga under. */
export function tidy(items: Item[]) {
	const first = items.findIndex((item) => item.heading);
	return items.map((item, i) => (i === first && item.level ? { ...item, level: undefined } : item));
}

/** Flyttar raderna så att de hamnar före `before`, eller sist. De behåller sin inbördes ordning. */
export function reorder(items: Item[], ids: string[], before?: string) {
	const moving = items.filter((item) => ids.includes(item.id));
	const end = before === undefined ? items.length : items.findIndex((item) => item.id === before);
	const stays = (item: Item) => !ids.includes(item.id);
	return tidy([...items.slice(0, end).filter(stays), ...moving, ...items.slice(end).filter(stays)]);
}

/** Raderna som något kan släppas ovanför. Undefined är sist. Grupper hamnar aldrig mitt i en annan. */
export function dropTargets(items: Item[], moving: Item): (string | undefined)[] {
	const headings = items.filter((item) => item.heading);
	let targets = items;
	if (moving.heading) targets = moving.level ? headings.slice(1) : headings.filter((h) => !h.level);
	return [...targets.map((item) => item.id), undefined];
}

/** Lägger gruppen under den ovanför, eller lyfter ut den efter gruppen den låg i. */
export function toggleLevel(items: Item[], id: string) {
	const heading = items.find((item) => item.id === id)!;
	const change = (all: Item[]) =>
		tidy(all.map((item) => (item.id === id ? { ...item, level: heading.level ? undefined : 1 } : item)));
	if (!heading.level) return change(items);

	const parent = blockOf(items, pathOf(items, id)[0].id);
	const next = items[items.indexOf(parent.at(-1)!) + 1];
	return change(reorder(items, blockOf(items, id).map((item) => item.id), next?.id));
}

/** Tar bort rubriken men behåller innehållet, som hamnar en nivå ut. */
export function dissolve(items: Item[], id: string) {
	const heading = items.find((item) => item.id === id)!;
	const [group, ...subgroups] = groupsOf(blockOf(items, id)).slice(1).flatMap((g) => [g, ...g.subgroups]);
	const own = group.items.map((item) => item.id);
	const outer = heading.level ? pathOf(items, id)[0].id : undefined;
	const start = items.findIndex((item) => item.id === outer) + 1;
	const next = items.find((item, i) => i >= start && item.heading);
	const promoted = subgroups.map((sub) => sub.heading!.id);
	return tidy(
		reorder(items, own, next?.id)
			.filter((item) => item.id !== id)
			.map((item) => (promoted.includes(item.id) ? { ...item, level: undefined } : item))
	);
}
