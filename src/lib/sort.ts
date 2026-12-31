import { aisleNamed, nameOfAisle, placeOf } from './aisles';
import { groupsOf, type Group } from './groups';
import { toItem, type Item } from './merge';

/** I butikens ordning. Det som inte känns igen hamnar sist, i den ordning det stod. */
function inOrder(items: Item[]) {
	return items
		.map((item) => ({ item, place: placeOf(item) }))
		.sort(({ place: a }, { place: b }) => {
			if (!a || !b) return Number(!a) - Number(!b);
			return a.aisle - b.aisle || a.rank - b.rank;
		})
		.map(({ item }) => item);
}

const rows = ({ heading, items, subgroups }: Group): Item[] => [
	...(heading ? [heading] : []),
	...inOrder(items),
	...subgroups.flatMap(rows)
];

/**
 * Lägger det som står utanför grupperna i butikens avdelningar. Det som redan ligger i en grupp stannar
 * där, så att det som flyttats för hand ligger rätt även nästa gång. Okända saker blir kvar överst.
 */
export function sortForStore(items: Item[]) {
	const [outside, ...groups] = groupsOf(items);
	const aisles = new Map<number, Group>();
	const own: Group[] = [];
	const extra: { aisle: number; group: Group }[] = [];
	for (const group of groups) {
		const aisle = aisleNamed(group.heading!.text);
		if (aisle === undefined) own.push(group);
		else if (aisles.has(aisle)) extra.push({ aisle, group });
		else aisles.set(aisle, group);
	}

	const unknown: Item[] = [];
	for (const item of outside.items) {
		const place = placeOf(item);
		if (!place) {
			unknown.push(item);
			continue;
		}
		const { heading, items: others = [], subgroups = [] } = aisles.get(place.aisle) ?? {};
		aisles.set(place.aisle, {
			// Fälls ut, så att det som läggs dit inte försvinner ur sikte.
			heading: heading
				? { ...heading, collapsed: undefined }
				: toItem({ text: nameOfAisle(place.aisle), heading: true }),
			items: [...others, item],
			subgroups
		});
	}

	const sorted = [...[...aisles].map(([aisle, group]) => ({ aisle, group })), ...extra]
		.sort((a, b) => a.aisle - b.aisle)
		.map(({ group }) => group);
	return { items: [...unknown, ...[...sorted, ...own].flatMap(rows)], unknown: unknown.length };
}

/** Finns det varor i listan, och skulle de hamna i en annan ordning? */
export function canSort(items: Item[]) {
	if (items.filter((item) => !item.heading && placeOf(item)).length < 2) return false;
	const sorted = sortForStore(items).items;
	return sorted.length !== items.length || sorted.some((item, i) => item.id !== items[i].id);
}
