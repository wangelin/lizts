import { describe, expect, it } from 'vitest';
import { label } from './amount';
import { parse } from './parse';

const texts = (input: string) => parse(input).items.map(label);

describe('en sak per rad', () => {
	it('delar på radbrytningar och hoppar över tomma rader', () => {
		expect(texts('mjölk\n\nägg\r\nbröd\n')).toEqual(['Mjölk', 'Ägg', 'Bröd']);
	});
	it('tar bort punkter, nummer och rutor men inte mängder', () => {
		expect(texts('- mjölk\n• ägg\n1. bröd\n2) smör\n- [ ] ost\n-kaffe\n☐ te')).toEqual([
			'Mjölk', 'Ägg', 'Bröd', 'Smör', 'Ost', 'Kaffe', 'Te'
		]);
		expect(texts('2 mjölk\n1.5 l grädde\n1,5 kg potatis\n3 st lök')).toEqual([
			'2 Mjölk', '1,5 l Grädde', '1,5 kg Potatis', '3 Lök'
		]);
	});
	it('behåller redan avbockat', () => {
		expect(parse('[x] mjölk\n[ ] ägg\n✅ bröd').items.map((i) => !!i.done)).toEqual([true, false, true]);
	});
	it('delar inte sysslor eller tillägg i onödan', () => {
		expect(texts('salt och peppar\n2 lök, hackad\nHämta paket')).toEqual([
			'Salt och peppar', '2 Lök, hackad', 'Hämta paket'
		]);
		expect(texts('Köp mjölk\nHandla present\nRing mormor')).toEqual([
			'Köp mjölk', 'Handla present', 'Ring mormor'
		]);
	});
});

describe('rubriker', () => {
	it('gör första rubriken till titel och resten till mellanrubriker', () => {
		expect(parse('Handla:\nmjölk\nFrukt:\näpplen')).toEqual({
			title: 'Handla',
			items: [{ text: 'Mjölk' }, { text: 'Frukt', heading: true }, { text: 'Äpplen' }]
		});
	});
	it('känner igen vanliga rubriker utan kolon', () => {
		expect(parse('Packlista\npass\ntandborste').title).toBe('Packlista');
	});
	it('hittar titeln även efter en hälsning', () => {
		expect(parse('Hej!\nAtt göra:\nstäda\ndiska')).toEqual({
			title: 'Att göra',
			items: [{ text: 'Städa' }, { text: 'Diska' }]
		});
	});
	it('läser rubrik och saker på samma rad', () => {
		expect(parse('Till festen: chips, dipp, läsk')).toEqual({
			title: 'Till festen',
			items: [{ text: 'Chips' }, { text: 'Dipp' }, { text: 'Läsk' }]
		});
	});
	it('förväxlar inte klockslag och länkar med rubriker', () => {
		expect(texts('Tandläkare 10:30\nhttps://example.com/a\nbada')).toEqual([
			'Tandläkare 10:30', 'https://example.com/a', 'Bada'
		]);
	});
});

describe('löpande sms', () => {
	it('plockar ut sakerna ur en fråga', () => {
		expect(parse('Hej! Kan du köpa mjölk, ägg och bröd? Kram')).toEqual({
			title: 'Handla',
			guessed: true,
			items: [{ text: 'Mjölk' }, { text: 'Ägg' }, { text: 'Bröd' }]
		});
		expect(texts('Hej gumman, kan du köpa mjölk och 1,5 kg potatis på vägen hem?')).toEqual([
			'Mjölk', '1,5 kg Potatis på vägen hem'
		]);
		expect(texts('Vi behöver blöjor, våtservetter och välling. Tack så mycket! ❤️')).toEqual([
			'Blöjor', 'Våtservetter', 'Välling'
		]);
	});
	it('klarar enkla uppräkningar', () => {
		expect(texts('mjölk, ägg,bröd')).toEqual(['Mjölk', 'Ägg', 'Bröd']);
		expect(texts('mjölk, ägg och bröd')).toEqual(['Mjölk', 'Ägg', 'Bröd']);
		expect(texts('ost (gouda, lagrad), kex')).toEqual(['Ost (gouda, lagrad)', 'Kex']);
	});
	it('behåller verben när det är sysslor', () => {
		expect(texts('Kan du hämta tvätten, köpa mjölk och ringa mormor?')).toEqual([
			'Hämta tvätten', 'Köpa mjölk', 'Ringa mormor'
		]);
		expect(texts('Köp mjölk, hämta paketet och ring mormor')).toEqual([
			'Köp mjölk', 'Hämta paketet', 'Ring mormor'
		]);
	});
	it.each([
		['kan du köpa ägg mjölk och bröd', ['Ägg', 'Mjölk', 'Bröd']],
		['köp ägg mjölk bröd', ['Ägg', 'Mjölk', 'Bröd']],
		['ägg mjölk och bröd', ['Ägg', 'Mjölk', 'Bröd']],
		['mjölk och bröd', ['Mjölk', 'Bröd']],
		['ägg mjölk röd lök krossade tomater', ['Ägg', 'Mjölk', 'Röd lök', 'Krossade tomater']],
		['handla 2 mjölk 6 ägg 1,5 kg potatis och bröd', ['2 Mjölk', '6 Ägg', '1,5 kg Potatis', 'Bröd']],
		['mjölk 2 ägg 12 passionsfrukt 3', ['2 Mjölk', '12 Ägg', '3 Passionsfrukt']],
		['mjölk 2 l smör ägg 6 st', ['2 l Mjölk', 'Smör', '6 Ägg']],
		['köp 2 dosor 3 lampor', ['2 Dosor', '3 Lampor']],
		['lättmjölk surdegsbröd toapapper, ost skinka', ['Lättmjölk', 'Surdegsbröd', 'Toapapper', 'Ost', 'Skinka']],
		['glöm inte ägg mjölk och bröd', ['Ägg', 'Mjölk', 'Bröd']]
	])('klarar sig utan komman: %s', (input, expected) => {
		expect(texts(input)).toEqual(expected);
	});
	it.each([
		'Röd lök', 'Krossade tomater', 'Tomat soppa', 'Lax till middag', 'Mjölk på vägen hem', 'Möte 10 mars',
		'Hämta mjölk bröd', 'Fråga Anna och Olle', 'Kaffe med Lisa', 'Anna och Olle', 'Ost riven', 'Boka bord 4 personer'
	])('håller ihop: %s', (input) => {
		expect(texts(input)).toEqual([input]);
	});
	it('förstår sådant man ska komma ihåg', () => {
		expect(parse('Glöm inte passet, nycklarna och biljetterna!')).toMatchObject({
			title: 'Kom ihåg',
			items: [{ text: 'Passet' }, { text: 'Nycklarna' }, { text: 'Biljetterna' }]
		});
		expect(texts('Glöm inte passet och nycklarna')).toEqual(['Passet', 'Nycklarna']);
		expect(texts('Kom ihåg att ringa banken, boka tandläkare och hämta paketet')).toEqual([
			'Ringa banken', 'Boka tandläkare', 'Hämta paketet'
		]);
		expect(texts('Kom ihåg att fråga Anna och Olle')).toEqual(['Fråga Anna och Olle']);
		expect(texts('Kom ihåg: ring banken, boka tandläkare')).toEqual(['Ring banken', 'Boka tandläkare']);
		expect(parse('Ta med badkläder, handduk och solkräm').title).toBe('Ta med');
		expect(parse('Glöm inte köpa mjölk och ägg')).toMatchObject({
			title: 'Handla',
			items: [{ text: 'Mjölk' }, { text: 'Ägg' }]
		});
		expect(texts('Mamma fyller år på fredag\nLämna bilen på service\nPasset går ut i mars')).toEqual([
			'Mamma fyller år på fredag', 'Lämna bilen på service', 'Passet går ut i mars'
		]);
	});
	it('tar bort tid och avsändare från kopierade chattar', () => {
		expect(texts('[14:22, 2026-03-12] Anna: mjölk\n[14:23, 2026-03-12] Anna: ägg')).toEqual([
			'Mjölk', 'Ägg'
		]);
	});
	it('behåller texten om bara en hälsning finns', () => {
		expect(texts('Hej!')).toHaveLength(1);
		expect(texts('  \n ')).toEqual([]);
	});
});
