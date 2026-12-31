import { expect, it } from 'vitest';
import { goods, nameOfAisle, placeOf } from './aisles';
import { merge, type Item } from './merge';
import { parse } from './parse';
import { canSort, sortForStore } from './sort';

const listOf = (text: string) => {
	const items: Item[] = [];
	merge(items, parse(text));
	return items;
};
const show = (items: Item[]) => items.map((item) => (item.level ? '>' : '') + (item.heading ? item.text.toUpperCase() : item.text)).join(' ');
const aisle = (text: string) => {
	const place = placeOf(listOf(text)[0]);
	return place && nameOfAisle(place.aisle);
};

it.each([
	['Frukt & grönt', 'äpplen, röd lök, morötter, vitlök, färsk basilika, gröna bönor, champinjoner, 2 kg potatis, spetskål, små tomater'],
	['Torrvaror', 'krossade tomater, 2 burkar majs, kokosmjölk, jordnötssmör, ris, jasminris, tomatpuré, pastasås, grönt te, kidneybönor, torkad oregano, tonfisk, makrill i tomatsås, tomat soppa, havregryn, oliver, saltgurka, svartpeppar, kakao, äppelmos, 2 burkar ananas'],
	['Kött & fisk', 'köttfärs, laxfilé, fläskfilet, kycklingfilé, räkor, varmrökt lax'],
	['Kylvaror', 'köttbullar, falukorv, skinka, hummus, färsk pasta, leverpastej, pizzadeg, kaviar'],
	['Bröd', 'bröd, hamburgerbröd, kanelbullar, frallor, tortillabröd, knäckebröd'],
	['Mejeri', 'lättmjölk, havremjölk, ägg, ost, prästost, smör, crème fraiche, yoghurt vanilj, yoghurt blåbär, mjölk till kaffet, köp mjölk, jäst'],
	['Drycker', 'juice apelsin, läsk, coca-cola, folköl, rödvin, 2 burkar öl, julmust, mineralvatten'],
	['Hygien & hälsa', 'tandkräm, schampo, munvatten, plåster, alvedon'],
	['Hushåll', 'toapapper, disksvamp, diskmedel, batterier, soppåsar, bakplåtspapper, värmeljus'],
	['Barn', 'blöjor, våtservetter, välling'],
	['Djur', 'kattmat, hundgodis'],
	['Frysvaror', 'glass, fiskpinnar, ärtor, frysta hallon, fryst spenat, pizza'],
	['Godis & snacks', 'godis, chips, choklad, cashewnötter, pepparkakor, ostbågar, popcorn, kex'],
	['Presenter', 'present till Anna, julklappar, presentpapper, tulpaner, böcker']
])('%s', (name, texts) => {
	const wrong = texts.split(', ').map((text) => [text, aisle(text)]).filter(([, found]) => found !== name);
	expect(wrong).toEqual([]);
});

it.each(['frukost', 'ringa mormor', 'boka tandläkare', 'tvätta tröjan', 'kompost', 'pass', 'skruvmejsel'])('%s känns inte igen', (text) => {
	expect(placeOf({ text })).toBeUndefined();
});

it('har varje vara på ett enda ställe', () => {
	const names = goods.map(({ name }) => name);
	expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
	expect(names.filter((name) => !name)).toEqual([]);
	// Ordet ska hitta till sin egen rad i registret, och inte till någon annans böjning.
	expect(goods.filter(({ name, aisle }) => placeOf({ text: name })?.aisle !== aisle).map(({ name }) => name)).toEqual([]);
});

it('lägger varorna i avdelningar och det okända överst', () => {
	const items = listOf('glass\nskruvmejsel\nmjölk\nbananer\npasta\ngodis\näpplen');
	expect(canSort(items)).toBe(true);
	const sorted = sortForStore(items);
	expect(show(sorted.items)).toBe(
		'Skruvmejsel FRUKT & GRÖNT Äpplen Bananer TORRVAROR Pasta MEJERI Mjölk FRYSVAROR Glass GODIS & SNACKS Godis'
	);
	expect(sorted.unknown).toBe(1);
	expect(canSort(sorted.items)).toBe(false);
});

it('fyller på grupper som finns och låter det som ligger i dem vara', () => {
	const items = listOf('mjölk\npäron\nGrillkväll:\nglass\nkorv\nFrukt:\nost\näpplen');
	const fruit = items.find((item) => item.text === 'Frukt')!;
	fruit.collapsed = true;
	const sorted = sortForStore(items).items;
	expect(show(sorted)).toBe('FRUKT Äpplen Päron Ost MEJERI Mjölk GRILLKVÄLL Korv Glass');
	expect(sorted[0].collapsed).toBeFalsy();
	expect(sorted[0].id).toBe(fruit.id);
});

it('behåller undergrupper och alla saker', () => {
	const items = listOf('mjölk\nMejeri:\nost\nMejeri > Fest:\ngrädde\nbrie');
	const sorted = sortForStore(items).items;
	expect(show(sorted)).toBe('MEJERI Mjölk Ost >FEST Grädde Brie');
	expect(new Set(sorted.map((item) => item.id))).toEqual(new Set(items.map((item) => item.id)));
});

it('erbjuds inte för annat än varor', () => {
	expect(canSort(listOf('ringa banken\nboka tandläkare\nmjölk'))).toBe(false);
	expect(canSort([])).toBe(false);
});
