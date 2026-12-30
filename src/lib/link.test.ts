import { expect, it } from 'vitest';
import { decode, encode } from './link';

const list = {
	id: 'abc',
	title: 'Handla till påsk 🐣',
	items: [
		{ text: 'Mjölk', done: true, amount: 1.5, unit: 'l' },
		{ text: 'Frukt', done: false, heading: true },
		{ text: 'Svenska', done: false, heading: true, level: 1 as const },
		{ text: 'Äpplen', done: false, amount: 6 },
		{ text: 'Citron', done: false }
	]
};

it('packar och packar upp en lista', async () => {
	const data = await encode(list);
	expect(data).toMatch(/^[\w-]+$/);
	expect(await decode(data)).toEqual(list);
});

it('ger korta länkar', async () => {
	const items = Array.from({ length: 30 }, (_, i) => ({ text: `Vara nummer ${i}`, done: false }));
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
