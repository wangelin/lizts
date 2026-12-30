import { describe, expect, it } from 'vitest';
import { allItems, blockOf, dissolve, dropTargets, groupsOf, pathOf, reorder, toggleLevel } from './groups';
import type { Item } from './merge';

/** Versaler är grupper, versaler med > framför är undergrupper: "a B b >C c". */
const make = (text: string) =>
	text.split(' ').map((word): Item => {
		const id = word.replace('>', '');
		const heading = id !== id.toLowerCase();
		return { id, text: id, done: false, ...(heading && { heading }), ...(word !== id && { level: 1 }) };
	});
const show = (items: Item[]) => items.map((item) => (item.level ? '>' : '') + item.id).join(' ');

const items = make('a B b >C c >D d E e');

describe('grupper', () => {
	it('bygger ett träd', () => {
		const [top, b, e] = groupsOf(items);
		expect(show(top.items)).toBe('a');
		expect(b.subgroups.map((sub) => sub.heading!.id)).toEqual(['C', 'D']);
		expect(show(allItems(b))).toBe('b c d');
		expect(show(allItems(e))).toBe('e');
	});
	it('vet vad en rubrik äger', () => {
		expect(show(blockOf(items, 'B'))).toBe('B b >C c >D d');
		expect(show(blockOf(items, 'C'))).toBe('>C c');
		expect(show(blockOf(items, 'b'))).toBe('b');
		expect(show(pathOf(items, 'd'))).toBe('B >D');
		expect(show(pathOf(items, 'a'))).toBe('');
	});
	it('föreslår bara rimliga platser', () => {
		const targets = (id: string) => dropTargets(items, items.find((item) => item.id === id)!);
		expect(targets('B')).toEqual(['B', 'E', undefined]);
		expect(targets('C')).toEqual(['C', 'D', 'E', undefined]);
		expect(targets('a')).toHaveLength(items.length + 1);
	});
	it('gör till undergrupp och tillbaka', () => {
		expect(show(toggleLevel(items, 'E'))).toBe('a B b >C c >D d >E e');
		expect(show(toggleLevel(items, 'C'))).toBe('a B b >D d C c E e');
		expect(show(toggleLevel(make('A a B b'), 'A'))).toBe('A a B b');
	});
	it('behåller innehållet när en grupp tas bort', () => {
		expect(show(dissolve(items, 'B'))).toBe('a b C c D d E e');
		expect(show(dissolve(items, 'D'))).toBe('a B b d >C c E e');
		expect(show(dissolve(items, 'E'))).toBe('a e B b >C c >D d');
	});
});

describe('ändra ordning', () => {
	const order = (ids: string, before?: string) => show(reorder(make('a b c d e'), [...ids], before));

	it('flyttar en eller flera', () => {
		expect(order('a', 'd')).toBe('b c a d e');
		expect(order('e', 'a')).toBe('e a b c d');
		expect(order('b')).toBe('a c d e b');
		expect(order('db', 'a')).toBe('b d a c e');
		expect(order('ad', 'c')).toBe('b a d c e');
	});
	it('ändrar inget när de släpps där de var', () => {
		for (const spot of ['b', 'c']) expect(order('b', spot)).toBe('a b c d e');
		expect(order('bc', 'c')).toBe('a b c d e');
	});
	it('lämnar aldrig en undergrupp utan grupp', () => {
		expect(show(reorder(make('A a >B b'), ['B', 'b'], 'A'))).toBe('B b A a');
	});
});
