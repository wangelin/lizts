import { describe, expect, it } from 'vitest';
import { label, splitAmount, step } from './amount';
import { merge, type Item } from './merge';
import { parse } from './parse';

function mergeAll(...texts: string[]) {
	const items: Item[] = [];
	let result = { added: 0, merged: 0 };
	for (const text of texts) result = merge(items, parse(text));
	return { rows: items.map((item) => (item.heading ? `${item.text}:` : label(item))), items, result };
}

describe('antal', () => {
	it.each([
		['2 mjölk', 'mjölk', 2, undefined],
		['2x mjölk', 'mjölk', 2, undefined],
		['mjölk x2', 'mjölk', 2, undefined],
		['mjölk 2x', 'mjölk', 2, undefined],
		['mjölk (2)', 'mjölk', 2, undefined],
		['mjölk 2 st', 'mjölk', 2, undefined],
		['Passionsfrukt 2', 'Passionsfrukt', 2, undefined],
		['röd lök 2', 'röd lök', 2, undefined],
		['ägg 12', 'ägg', 12, undefined],
		['två mjölk', 'mjölk', 2, undefined],
		['en liter mjölk', 'mjölk', 1, 'l'],
		['500g köttfärs', 'köttfärs', 500, 'g'],
		['köttfärs 500 g', 'köttfärs', 500, 'g'],
		['2 burkar krossade tomater', 'krossade tomater', 2, 'burk'],
		['½ gurka', 'gurka', 0.5, undefined],
		['2 lök', 'lök', 2, undefined],
		['1 bröd', 'bröd', undefined, undefined]
	])('%s', (input, text, amount, unit) => {
		expect(splitAmount(input)).toEqual({ text, amount, unit });
	});
	it.each([
		'24 december', '10 min promenad', 'kapitel 4', 'läsa kapitel 4', 'omega 3', 'en bok till Anna', '2-3 lökar', 'Tandläkare 10:30',
		'ring 2 personer', '3 rätters middag', 'mellanmjölk 1,5%', '2 x 400 g tomater', '0 mjölk'
	])('rör inte: %s', (input) => {
		expect(splitAmount(input)).toEqual({ text: input });
	});
	it('stegar rimligt', () => {
		const walk = (amount: number | undefined, unit: string | undefined, direction: 1 | -1) =>
			step({ amount, unit }, direction)?.amount;
		expect(walk(undefined, undefined, 1)).toBe(2);
		expect(step({ amount: 2 }, -1)).toEqual({});
		expect(step({}, -1)).toBeUndefined();
		expect(walk(1.5, 'kg', 1)).toBe(2);
		expect(walk(1.5, 'kg', -1)).toBe(1);
		expect(walk(500, 'g', 1)).toBe(600);
		expect(walk(100, 'g', -1)).toBe(90);
		expect(walk(0.5, 'l', -1)).toBeUndefined();
	});
});

describe('slå ihop listor', () => {
	it('räknar upp det som finns och lägger till resten', () => {
		const { rows, result } = mergeAll('mjölk\n6 ägg\nbröd', 'Mammas lista:\n- 2 mjölk\n- Ägg x12\n- smör');
		expect(rows).toEqual(['3 Mjölk', '18 Ägg', 'Bröd', 'Smör']);
		expect(result).toEqual({ added: 1, merged: 2 });
	});
	it('räknar om vikt och volym', () => {
		expect(mergeAll('500 g köttfärs\n3 dl grädde', '1 kg köttfärs\n1 l grädde').rows).toEqual([
			'1,5 kg Köttfärs', '1,3 l Grädde'
		]);
		expect(mergeAll('1 burk majs', '2 burkar majs').rows).toEqual(['3 burkar Majs']);
	});
	it('håller isär det som inte går att summera', () => {
		expect(mergeAll('2 paket smör', '500 g smör').rows).toEqual(['2 paket Smör', '500 g Smör']);
	});
	it('förstår ental och flertal', () => {
		expect(mergeAll('tomat\n2 gurkor\nsocker', '3 tomater\ngurka\nsockor').rows).toEqual([
			'4 Tomater', '3 Gurkor', 'Socker', 'Sockor'
		]);
	});
	it('slår ihop dubbletter redan i första texten', () => {
		expect(mergeAll('mjölk, ägg, mjölk').rows).toEqual(['2 Mjölk', 'Ägg']);
	});
	it('räknar inte sysslor', () => {
		expect(mergeAll('Ring mormor\nstäda', 'ring mormor').rows).toEqual(['Ring mormor', 'Städa']);
	});
	it('räknar inte sådant man ska komma ihåg', () => {
		const text = 'Mamma fyller år på fredag\nMöte 10:30';
		expect(mergeAll(text, text).rows).toEqual(['Mamma fyller år på fredag', 'Möte 10:30']);
		const { items } = mergeAll('passet\n2 biljetter');
		merge(items, parse('passet\n1 biljett'), { counts: false });
		expect(items.map(label)).toEqual(['Passet', '3 Biljetter']);
	});
	it('rör inte det som redan är avbockat', () => {
		const { items } = mergeAll('[x] mjölk', 'mjölk');
		expect(items.map((item) => [item.text, item.done, item.amount])).toEqual([
			['Mjölk', true, undefined], ['Mjölk', false, undefined]
		]);
	});
	it('följer rubrikerna', () => {
		expect(mergeAll('Handla:\nmjölk\nFrukt:\näpplen\nBad:\ntvål', 'Frukt:\n2 äpplen\npäron').rows).toEqual([
			'Mjölk', 'Frukt:', '3 Äpplen', 'Päron', 'Bad:', 'Tvål'
		]);
		expect(mergeAll('Packlista:\nAnna:\npass\nOlle:\npass').rows).toEqual(['Anna:', 'Pass', 'Olle:', 'Pass']);
		expect(mergeAll('mjölk', 'Frukt:').rows).toEqual(['Mjölk', 'Frukt:']);
		expect(mergeAll('mjölk\nFrukt:\näpplen', 'smör').rows).toEqual(['Mjölk', 'Smör', 'Frukt:', 'Äpplen']);
	});
	it('klarar undergrupper', () => {
		const text = 'Resa:\nAnna:\npass\nAnna > Kläder:\nstrumpor\nOlle > Kläder:\nstrumpor';
		const { items } = mergeAll(text);
		const show = () => items.map((item) => (item.level ? '> ' : '') + label(item));
		expect(show()).toEqual(['Anna', 'Pass', '> Kläder', 'Strumpor', 'Olle', '> Kläder', 'Strumpor']);
		merge(items, parse('2 tröjor\nstrumpor'), { target: ['Olle', 'Kläder'] });
		merge(items, parse('Anna > Bad:\ntandborste\nAnna:\nladdare'));
		expect(show()).toEqual([
			'Anna', 'Pass', 'Laddare', '> Kläder', 'Strumpor', '> Bad', 'Tandborste',
			'Olle', '> Kläder', '2 Strumpor', '2 Tröjor'
		]);
	});
	it('blandar inte ihop listans namn med en grupp', () => {
		const text = 'Mat:\n2 mjölk\n\nMat > Grillkväll:\n4 korvar\n\nKom ihåg:\nring mormor';
		const show = (items: Item[]) => items.map((item) => (item.level ? '> ' : '') + label(item));
		const own = ['2 Mjölk', 'Grillkväll', '4 Korvar', 'Kom ihåg', 'Ring mormor'];
		expect(show(mergeAll(text).items)).toEqual(own);
		// Finns gruppen Mat redan hör det hemma där.
		expect(show(mergeAll('Helgen:\nsnus\nMat:\nmjölk', text).items)).toEqual([
			'Snus', 'Mat', '3 Mjölk', '> Grillkväll', '4 Korvar', 'Kom ihåg', 'Ring mormor'
		]);
		// Samma text en gång till, eller bara en del av den, in i listan Mat.
		const { items } = mergeAll(text);
		merge(items, parse('Mat > Grillkväll:\n2 korvar\nMat:\nost'), { name: 'Mat' });
		expect(show(items)).toEqual(['2 Mjölk', 'Ost', 'Grillkväll', '6 Korvar', 'Kom ihåg', 'Ring mormor']);
	});
	it('gör en ny grupp av rubriken överst, om den säger något', () => {
		const into = (text: string, start = 'mjölk\nBad:\ntvål', name = 'Mat') => {
			const { items } = mergeAll(start);
			merge(items, parse(text), { name });
			return items.map((item) => (item.level ? '> ' : '') + (item.heading ? `${item.text}:` : label(item))).join(' ');
		};
		expect(into('Frukt:\näpple\npäron')).toBe('Mjölk Bad: Tvål Frukt: Äpple Päron');
		expect(into('Frukt: äpple, päron')).toBe('Mjölk Bad: Tvål Frukt: Äpple Päron');
		expect(into('Packlista\npass\ntvål')).toBe('Mjölk Bad: 2 Tvål Packlista: Pass');
		expect(into('Kom ihåg:\nring mormor')).toBe('Mjölk Bad: Tvål Kom ihåg: Ring mormor');
		// Allmänna rubriker, gissade titlar och listans eget namn blir ingen grupp.
		for (const text of ['Handla:\nost', 'Mammas lista:\nost', 'Lista 30 december:\nost', 'Mat:\nost', 'köp ost och mjölk']) {
			expect(into(text)).toMatch(/^2? ?Mjölk Ost Bad: Tvål$/);
		}
		expect(into('Helgen:\nFrukt:\näpple')).toBe('Mjölk Bad: Tvål Frukt: Äpple');
		// Inne i en grupp blir det en undergrupp.
		const { items } = mergeAll('Resa:\nAnna:\npass');
		merge(items, parse('Kläder:\nstrumpor'), { name: 'Resa', target: ['Anna'] });
		expect(items.map((item) => (item.level ? '> ' : '') + item.text)).toEqual(['Anna', 'Pass', '> Kläder', 'Strumpor']);
	});
	it('lägger till i en vald grupp', () => {
		const { items } = mergeAll('mjölk\nFrukt:\näpplen\nBad:\ntvål');
		merge(items, parse('äpple\npäron'), { target: ['Frukt'] });
		expect(items.map(label)).toEqual(['Mjölk', 'Frukt', '2 Äpplen', 'Päron', 'Bad', 'Tvål']);
	});
});
