import { describe as group, expect, it } from 'vitest';
import { label } from './amount';
import { codeOf } from './code';
import { decode, encode, linkIn } from './link';
import { merge, type Item } from './merge';
import { parse } from './parse';
import { describe, printOf, stamp, sync, type List } from './sync';

const START = 1_800_000_000;

/** En telefon med en egen kopia, en egen klocka och samma sätt att spara som appen. */
class Phone {
	list: List;
	constructor(
		list: List,
		public now: number
	) {
		this.list = structuredClone(list);
	}
	edit(change: (list: List) => void) {
		const before = structuredClone(this.list);
		this.now += 10;
		change(this.list);
		stamp(before, this.list, this.now);
	}
	add = (text: string) => this.edit((list) => merge(list.items, parse(text), { name: list.title }));
	get = (text: string) => this.list.items.find((item) => item.text === text)!;
	tick = (text: string) => this.edit(() => (this.get(text).done = !this.get(text).done));
	remove = (text: string) => this.edit((list) => (list.items = list.items.filter((i) => i.text !== text)));
	async send(to: Phone) {
		this.list.sent = printOf(this.list);
		const got = (await decode(await encode(this.list)))!;
		const before = structuredClone(to.list);
		Object.assign(to.list, sync(to.list, got), { sent: printOf(got) });
		to.now += 10;
		return describe(before, to.list);
	}
	show = () =>
		this.list.items.map((i) => (i.done ? '✓' : '') + (i.level ? '>' : '') + (i.heading ? i.text.toUpperCase() : label(i)));
}

async function couple(text: string, skew = 0) {
	const items: Item[] = [];
	merge(items, parse(text));
	const list: List = { id: 'abc', title: 'Mat', created: START * 1000, source: '', items, sent: '' };
	return [new Phone(list, START), new Phone((await decode(await encode(list))) as List, START + skew)] as const;
}

group('skicka fram och tillbaka', () => {
	it('kompletterar samma lista utan att räkna dubbelt', async () => {
		const [me, her] = await couple('2 mjölk\nägg');
		her.list.sent = '';
		her.add('smör');
		expect(await her.send(me)).toBe('1 ny');
		me.add('ost\n3 mjölk');
		me.tick('Ägg');
		expect(await me.send(her)).toBe('1 ny, 1 avbockad, 1 ändrad');
		expect(her.show()).toEqual(['5 Mjölk', '✓Ägg', 'Smör', 'Ost']);
		expect(await her.send(me)).toBe('');
		expect(me.show()).toEqual(her.show());
	});

	it('behåller bådas ändringar när man ändrat samtidigt', async () => {
		const [me, her] = await couple('mjölk\nägg\nbröd\nost');
		me.tick('Mjölk');
		me.remove('Ost');
		her.edit(() => (her.get('Mjölk').amount = 3));
		her.add('Frukt:');
		her.add('Frukt:\näpple');
		her.edit((list) => (list.title = 'Helgen'));
		await me.send(her);
		await her.send(me);
		expect(me.show()).toEqual(['✓3 Mjölk', 'Ägg', 'Bröd', 'FRUKT', 'Äpple']);
		expect(her.show()).toEqual(me.show());
		expect(me.list.title).toBe('Helgen');
		expect(printOf(me.list)).toBe(printOf(her.list));
	});

	it('låter inte det borttagna komma tillbaka, om man inte ångrar', async () => {
		const [me, her] = await couple('mjölk\nägg');
		const milk = structuredClone(me.list.items);
		me.remove('Mjölk');
		expect(await her.send(me)).toBe('');
		expect(await me.send(her)).toBe('1 borttagen');
		me.edit((list) => (list.items = milk));
		expect(await me.send(her)).toBe('1 ny');
		expect(her.show()).toEqual(['Mjölk', 'Ägg']);
	});

	it('slår ihop samma sak som båda skrivit upp', async () => {
		const [me, her] = await couple('ägg');
		me.add('mjölk');
		her.add('2 mjölk');
		await me.send(her);
		await her.send(me);
		expect(her.show()).toEqual(['Ägg', '2 Mjölk']);
		expect(me.show()).toEqual(her.show());
	});

	it('behåller både nytt namn och nytt antal på samma sak', async () => {
		const [me, her] = await couple('2 mjölk\nägg');
		me.edit(() => (me.get('Mjölk').text = 'Havremjölk'));
		her.edit(() => (her.get('Mjölk').amount = 5));
		await me.send(her);
		expect(her.show()).toEqual(['5 Havremjölk', 'Ägg']);
		await her.send(me);
		expect(me.show()).toEqual(['5 Havremjölk', 'Ägg']);
		me.edit(() => (me.get('Havremjölk').amount = 1));
		await me.send(her);
		expect(her.show()).toEqual(['1 Havremjölk', 'Ägg']);
	});

	it('gör en grupp av två med samma namn', async () => {
		const [me, her] = await couple('mjölk\nost');
		me.add('Frukt:');
		me.add('Frukt:\näpple\n2 päron\nFrukt > Bär:\nhallon');
		her.add('Frukt:');
		her.add('Frukt:\nbanan\npäron\nFrukt > Bär:\nblåbär\nBad:\ntvål');
		await me.send(her);
		await her.send(me);
		expect(her.show()).toEqual(me.show());
		const [frukt, bar, bad] = ['FRUKT', '>BÄR', 'BAD'].map((name) => me.show().indexOf(name));
		expect(me.show()).toHaveLength(11);
		expect(me.show().slice(frukt + 1, bar).sort()).toEqual(['2 Päron', 'Banan', 'Äpple'].sort());
		expect(me.show().slice(bar + 1, bad < bar ? undefined : bad).sort()).toEqual(['Blåbär', 'Hallon']);
	});

	it('förstår tider från innan namn och antal skildes åt', () => {
		const item = { id: 'a', text: 'Mjölk', done: false };
		const list = { id: 'x', title: 'Mat', created: 0 };
		const old = { ...list, items: [{ ...item, amount: 2, at: 5 }] };
		const older = { ...list, items: [{ ...item, amount: 9, at: 3 }] };
		expect(sync(old, older).items[0].amount).toBe(2);
		expect(sync(older, old).items[0].amount).toBe(2);
	});

	it('tål gamla länkar och klockor som går fel', async () => {
		const [me, her] = await couple('mjölk\nägg', 3600);
		const old = await encode(her.list);
		her.tick('Mjölk');
		await her.send(me);
		me.tick('Mjölk');
		await me.send(her);
		expect(her.show()).toEqual(['Mjölk', 'Ägg']);
		me.add('ost');
		Object.assign(me.list, sync(me.list, (await decode(old))!));
		expect(me.show()).toEqual(['Mjölk', 'Ägg', 'Ost']);
	});

	it('följer den senaste ordningen och håller ihop grupper', async () => {
		const [me, her] = await couple('mjölk\nägg\nFrukt:\näpple\npäron');
		me.edit((list) => list.items.reverse().sort((a, b) => ' MÄFÄP'.indexOf(a.text[0]) - ' MÄFÄP'.indexOf(b.text[0])));
		me.edit((list) => (list.items = ['Ägg', 'Mjölk', 'Frukt', 'Päron', 'Äpple'].map((t) => list.items.find((i) => i.text === t)!)));
		her.add('Frukt:\nbanan\nBad:\ntvål');
		her.add('bröd');
		await me.send(her);
		await her.send(me);
		expect(me.show()).toEqual(her.show());
		const text = me.show().join(' ');
		expect(text).toMatch(/^.*Ägg.*FRUKT.*Banan.*BAD Tvål$/);
		expect(text.indexOf('Bröd')).toBeLessThan(text.indexOf('FRUKT'));
	});

	it('blir alltid lika till slut, vad man än gör', async () => {
		let seed = 7;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		const words = ['mjölk', 'ägg', 'ost', 'bröd', '2 päron', 'Frukt:\nbanan', 'Bad:\ntvål', 'Frukt > Bär:\nhallon'];
		for (let round = 0; round < 60; round++) {
			const phones = await couple('mjölk\nägg\nFrukt:\näpple');
			for (let i = 0; i < 25; i++) {
				const phone = phones[random(2)];
				const { items } = phone.list;
				const one = items[random(items.length || 1)];
				const action = random(7);
				if (action === 0 || !one) phone.add(words[random(words.length)]);
				else if (action === 1) phone.edit(() => (one.done = !one.done && !one.heading));
				else if (action === 2) phone.edit((list) => (list.items = items.filter((item) => item !== one)));
				else if (action === 3 && !one.heading) phone.edit(() => (one.amount = 2 + random(5)));
				else if (action === 4) phone.edit((list) => list.items.push(list.items.splice(random(items.length), 1)[0]));
				else if (action === 5) phone.edit(() => (one.text = one.heading ? ['Frukt', 'Bad', 'Kyl'][random(3)] : `Sak ${random(9)}`));
				else await phone.send(phones[phone === phones[0] ? 1 : 0]);
			}
			await phones[0].send(phones[1]);
			await phones[1].send(phones[0]);
			expect(phones[0].show()).toEqual(phones[1].show());
			expect(await phones[0].send(phones[1])).toBe('');
		}
	});
});

it('ger samma namn för samma lista', () => {
	expect(codeOf('abc')).toBe(codeOf('abc'));
	expect(codeOf('abc')).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
	const codes = Array.from({ length: 500 }, (_, i) => codeOf(`lista${i}`));
	expect(new Set(codes).size).toBeGreaterThan(480);
});

it('hittar länken i ett helt sms', () => {
	expect(linkIn('Mat (happy-otter-blue) https://wangelin.github.io/lizts/#/d/abc_-1 kram')).toBe('abc_-1');
	expect(linkIn('mjölk och ägg')).toBeUndefined();
});
