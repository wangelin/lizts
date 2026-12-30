import { expect, it } from 'vitest';
import { decode, encode } from './link';

const list = {
	id: 'abc',
	title: 'Handla till påsk 🐣',
	created: 1_800_000_000_000,
	titleAt: 1_800_000_050,
	orderAt: undefined,
	gone: { x: 1_800_000_070 },
	items: [
		{ id: 'a', at: undefined, doneAt: 1_800_000_010, text: 'Mjölk', done: true, amount: 1.5, unit: 'l' },
		{ id: 'b', at: undefined, doneAt: 1_800_000_010, text: 'Frukt', done: false, heading: true },
		{ id: 'c', at: undefined, doneAt: 1_800_000_010, text: 'Svenska', done: false, heading: true, level: 1 as const },
		{ id: 'd', at: undefined, doneAt: 1_800_000_010, text: 'Äpplen', done: false, amount: 6 },
		{ id: 'e', at: undefined, doneAt: 1_800_000_010, text: 'Citron', done: false }
	]
};

it('packar och packar upp en lista', async () => {
	const data = await encode(list);
	expect(data).toMatch(/^[\w-]+$/);
	expect(await decode(data)).toEqual(list);
});

it('ger korta länkar', async () => {
	const items = Array.from({ length: 30 }, (_, i) => ({ id: `id${i}`, text: `Vara nummer ${i}`, done: false }));
	expect((await encode({ ...list, items })).length).toBeLessThan(500);
});

it('klarar trasiga länkar', async () => {
	const data = await encode(list);
	expect(await decode(data.slice(0, -10))).toBeUndefined();
	expect(await decode('hej')).toBeUndefined();
	expect(await decode('')).toBeUndefined();
	const bomb = await encode({ ...list, title: 'a'.repeat(1000) }).then(decode);
	expect(bomb?.title).toHaveLength(1000);
	const huge = new Blob(['a'.repeat(5_000_000)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
	const bytes = new Uint8Array(await new Response(huge).arrayBuffer());
	expect(await decode(btoa(String.fromCharCode(...bytes)))).toBeUndefined();
});

it('läser de första länkarna, som saknade id', async () => {
	const first = 'i1ZKKTIvMqvMqsqtTMzLMyixVNJR8kjMS8lJVNKJVvLNOrwtJ1tJx0DHKFYnWulwS3q6ko4hiOlWVJpdogQTLijISc0DKTPUM9VRyk5XAgk7Z5YU5YNEY2MB';
	const linked = await decode(first);
	expect(linked?.title).toBe('Handla');
	expect(linked?.id).toMatch(/-kopia$/);
	expect(linked?.items.map((item) => item.text)).toEqual(['Mjölk', 'Ägg', 'Frukt', 'Äpplen', 'Citron']);
});
