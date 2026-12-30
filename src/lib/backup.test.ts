import { expect, it } from 'vitest';
import { backupFile, readBackup } from './backup';
import type { List } from './sync';

const list: List = {
	id: 'abc',
	title: 'Mat',
	created: 1_800_000_000_000,
	titleAt: undefined,
	orderAt: 1_800_000_020,
	source: 'mjölk',
	sent: '1.x',
	counts: true,
	gone: { x: 1_800_000_010 },
	items: [
		{ id: 'a', text: 'Frukt', done: false, heading: true, collapsed: true },
		{ id: 'b', text: 'Bär', done: false, heading: true, level: 1 },
		{ id: 'c', text: 'Hallon', done: true, amount: 2, unit: 'ask', at: 1_800_000_005, moreAt: 0, doneAt: 1_800_000_006 }
	]
};

it('sparar och läser tillbaka allt', async () => {
	const file = backupFile([list], new Date(2026, 11, 30));
	expect(file.name).toBe('lizts-2026-12-30.txt');
	expect(readBackup(await file.text())).toEqual([list]);
});

it('säger nej till andra filer och hoppar över trasiga listor', () => {
	expect(readBackup('mjölk\nägg')).toBeUndefined();
	expect(readBackup('{"lists":[]}')).toBeUndefined();
	const broken = [null, { id: 1 }, { id: 'x', title: 'X', items: [null, { id: 'a' }, { id: 'b', text: 'Ost' }] }];
	const lists = readBackup(JSON.stringify({ app: 'lizts', lists: broken }))!;
	expect(lists).toHaveLength(1);
	expect(lists[0].items).toEqual([{ id: 'b', text: 'Ost', done: false }]);
});
