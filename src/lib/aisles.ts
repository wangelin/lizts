import { isUnit, TASK_VERB } from './amount';
import { normalize } from './merge';
import { formsOf, lookup } from './words';

/*
 * Avdelningarna i den ordning man går i butiken, och vad som finns i dem. Varorna står i grundform och
 * hamnar i samma ordning på listan. Sammansättningar känns igen på slutet: "lättmjölk" hittar mjölk.
 * Hamnar något fel, t.ex. för att "kokosmjölk" slutar på mjölk: skriv in hela ordet där det hör hemma.
 */
const AISLES: { name: string; aliases: string; goods: string }[] = [
	{
		name: 'Frukt & grönt',
		aliases: 'frukt, grönt, grönsaker, frukt och grönt, frukt och grönsaker, frukt & grönsaker, grönsaker och frukt, bär',
		goods: `
			frukt, äpple, päron, banan, apelsin, clementin, mandarin, satsuma, blodapelsin, grapefrukt, pomelo, citron, lime,
			druva, vindruva, melon, vattenmelon, mango, ananas, kiwi, passionsfrukt, granatäpple, papaya, persika, nektarin,
			plommon, aprikos, körsbär, fikon, färska dadlar, bär, jordgubbe, hallon, blåbär, björnbär, lingon, vinbär, krusbär,
			rabarber, grönsak, sallad, isbergssallad, romansallad, ruccola, rucola, babyspenat, spenat, mangold, gurka, tomat,
			körsbärstomat, paprika, avokado, avocado, majskolv, chili, jalapeno, potatis, färskpotatis, sötpotatis, bakpotatis,
			mandelpotatis, lök, gullök, rödlök, vitlök, purjolök, salladslök, schalottenlök, silverlök, knipplök, morot, morötter,
			palsternacka, rotselleri, selleri, stjälkselleri, blekselleri, kålrot, rödbeta, polkabeta, gulbeta, rädisa, rättika,
			jordärtskocka, kronärtskocka, pepparrot, ingefära, gurkmeja färsk, broccoli, blomkål, vitkål, rödkål, grönkål, svartkål,
			spetskål, savojkål, salladskål, brysselkål, pak choi, fänkål, sparris, zucchini, squash, aubergine, pumpa,
			butternutpumpa, sockerärta, haricots verts, brytböna, gröna bönor, svamp, champinjon, kantarell, portabello,
			shiitake, grodd, böngrodd, skott, basilika, persilja, dill, koriander, gräslök, mynta, timjan, rosmarin, salvia,
			citrongräs, kruka kryddor, örter`
	},
	{
		name: 'Torrvaror',
		aliases: 'torrvara, skafferi, skafferivaror, kolonial, konserver, bakning, kryddor',
		goods: `
			kaffe, bryggkaffe, snabbkaffe, espresso, kaffekapsel, kaffeböna, te, tepåse, grönt te, rooibos, kakao, o'boy, oboy,
			chokladpulver, müsli, musli, granola, flingor, cornflakes, corn flakes, havrekuddar, havregryn, gryn, rågflingor,
			havrekli, gröt, grötris, nyponsoppa, blåbärssoppa, mjöl, vetemjöl, rågmjöl, dinkelmjöl, grahamsmjöl, maizena,
			majsstärkelse, potatismjöl, ströbröd, panko, socker, strösocker, florsocker, farinsocker, råsocker, pärlsocker,
			vaniljsocker, vaniljstång, vaniljsås, vaniljkräm, sötströ, sirap, honung, bakpulver, bikarbonat, torrjäst, gelatin,
			bakchoklad, blockchoklad, kokosflingor, kokos, strössel, mandelmassa, marsipan, mandel, mandelspån, russin, dadlar,
			torkad frukt, katrinplommon, linfrö, chiafrö, solroskärna, solrosfrö, pumpafrö, pumpakärna, sesamfrö, pinjenöt,
			psyllium, pasta, spaghetti, makaron, penne, fusilli, tagliatelle, lasagneplattor, lasagneplatta, risoni, nudel, glasnudel,
			äggnudel, ris, jasminris, basmatiris, sushiris, risottoris, arborioris, matvete, couscous, bulgur, quinoa, polenta,
			lins, böna, kidneyböna, kikärta, kikärter, bönor, majs, krossade tomater, passerade tomater, hela tomater,
			körsbärstomater på burk, soltorkade tomater, tomatpuré, tomatpure, puré, oliv, kapris, saltgurka, smörgåsgurka,
			ättiksgurka, inlagd gurka, bostongurka, syltlök, inlagd lök, inlagda rödbetor, surkål, kronärtskockshjärta, tonfisk,
			makrill, sardin, ansjovis, fiskbulle, musslor på burk, konserv, soppa, ärtsoppa, tomatsoppa, buljong, fond, kalvfond,
			kokosmjölk, kokosgrädde, sås, tomatsås, pastasås, currypasta, tacosås, tacokrydda, taco, tacos, tacoskal, tortillachips,
			salsa, soja, sojasås, fisksås, ostronsås, sweet chili, sriracha, tabasco, worcestershiresås, ketchup, senap, majonnäs,
			majonäs, bbqsås, dressing, pesto, tahini, olja, olivolja, rapsolja, solrosolja, sesamolja, kokosolja, vinäger, balsamico,
			balsamvinäger, ättika, ättiksprit, sylt, marmelad, mos, äppelmos, lingonsylt, jordnötssmör, nutella, potatismospulver,
			salt, flingsalt, peppar, svartpeppar, vitpeppar, krydda, kryddpeppar, paprikapulver, chilipulver, chiliflakes, curry,
			gurkmeja, spiskummin, kummin, kanel, kardemumma, saffran, nejlika, muskot, muskotnöt, oregano, lagerblad, lökpulver,
			vitlökspulver, garam masala, riskaka, majskaka`
	},
	{
		name: 'Kött & fisk',
		aliases: 'kött, fisk, kött och fisk, fisk och skaldjur, manuell disk',
		goods: `
			kött, nötkött, fläskkött, lammkött, grytbit, köttfärs, nötfärs, blandfärs, fläskfärs, kycklingfärs, färs, högrev, biff,
			ryggbiff, lövbiff, entrecote, entrecôte, oxfilé, fläskfilé, fläskkarré, fläsk, sidfläsk, kotlett, revben, revbensspjäll,
			lamm, lammstek, stek, kalv, vilt, filé, file, filet, kyckling, kycklingfilé, kycklinglår, kycklingklubba, kalkon, anka,
			hamburgare, burgare, fisk, lax, laxfilé, gravlax, torsk, torskrygg, sej, kolja, rödspätta, röding, regnbåge, strömming,
			räka, skaldjur, mussla, krabba, hummer, bläckfisk, scampi`
	},
	{
		name: 'Kylvaror',
		aliases: 'kylvara, kyl, kylt, kyldisk, chark, charkuterier, pålägg, delikatesser',
		goods: `
			pålägg, skinka, julskinka, salami, prosciutto, serrano, rostbiff, leverpastej, pastej, medvurst, kassler, bacon, korv, falukorv,
			prinskorv, grillkorv, varmkorv, isterband, chorizo, köttbulle, blodpudding, pannkaka, kåldolme, sill, inlagd sill, matjessill,
			kaviar, kalles, rom, löjrom, stenbitsrom, tofu, quorn, vegofärs, sojafärs, falafel, hummus, tzatziki, guacamole, dipp,
			aioli, bearnaise, bearnaisesås, rhode island, kebab, färskpasta, färsk pasta, tortellini, ravioli, gnocchi, lasagne, pajdeg, smördeg,
			pizzadeg, deg, paj, potatissallad, rödbetssallad, coleslaw, skagenröra, färdigmat, matlåda, sushi`
	},
	{
		name: 'Bröd',
		aliases: 'bageri, bröd och kakor, bröd & bullar',
		goods: `
			bröd, limpa, fralla, baguette, ciabatta, surdegsbröd, rågbröd, rostbröd, toast, formfranska, franska, levain, bagel,
			hamburgerbröd, korvbröd, pitabröd, tunnbröd, polarbröd, hönökaka, mjukkaka, tekaka, naanbröd, naan, tortilla, tortillabröd,
			wraps, knäckebröd, skorpa, croissant, bulle, kanelbulle, lussebulle, lussekatt, wienerbröd, semla, muffin, muffins, munk,
			sockerkaka, tårta, prinsesstårta, tårtbotten`
	},
	{
		name: 'Mejeri',
		aliases: 'mejerivaror, mejeri och ägg, mejeri & ägg, mejeri och ost, ost',
		goods: `
			mjölk, havremjölk, havredryck, mandeldryck, sojadryck, laktosfri mjölk, chokladmjölk, fil, filmjölk, a-fil, yoghurt,
			yogurt, kefir, kvarg, skyr, keso, kesella, cottage cheese, turkisk yoghurt, grädde, vispgrädde, matlagningsgrädde, gräddfil,
			crème, creme, fraiche, havregrädde, imat, smör, bregott, margarin, matfett, lätta, ost, hårdost, prästost, hushållsost,
			herrgårdsost, grevé, greve, brie, camembert, ädelost, grönmögelost, cheddar, gouda, mozzarella, parmesan, västerbottensost,
			halloumi, fetaost, feta, salladsost, getost, färskost, philadelphia, mjukost, messmör, riven ost, ägg, jäst, risifrutti,
			fruktyoghurt`
	},
	{
		name: 'Drycker',
		aliases: 'dryck, dricka, läsk, systembolaget',
		goods: `
			dryck, dricka, vatten, mineralvatten, bubbelvatten, kolsyrat vatten, ramlösa, loka, juice, apelsinjuice, smoothie, must,
			äppelmust, julmust, påskmust, saft, festis, iste, läsk, sockerdricka, cola, pepsi, fanta, sprite, zingo, trocadero, tonic,
			ginger ale, energidryck, sportdryck, proteindryck, red bull, redbull, nocco, celsius, öl, lättöl, folköl, starköl, cider, vin, rödvin,
			rosévin, glögg, champagne, prosecco, cava, bubbel, sprit, whisky, kolsyrepatron`
	},
	{
		name: 'Hygien & hälsa',
		aliases: 'hygien, apotek, apoteket, skönhet, hygienartiklar, hälsa',
		goods: `
			tvål, handtvål, duschtvål, duschkräm, duschgel, schampo, shampoo, balsam, hårspray, hårvax, hårsnodd, tandkräm, tandborste,
			tandtråd, munvatten, munskölj, deodorant, deo, rakhyvel, rakblad, raklödder, kräm, hudkräm, handkräm, ansiktskräm, solkräm,
			solskydd, lotion, cerat, läppbalsam, smink, mascara, nagellack, bomull, bomullsrondell, tops, binda, trosskydd, tampong,
			kondom, plåster, handsprit, näsduk, linsvätska, alvedon, ipren, panodil, värktablett, nässpray, halstablett, hostmedicin,
			medicin, vitamin, d-vitamin, kosttillskott`
	},
	{
		name: 'Hushåll',
		aliases: 'hem, hem och hushåll, hushållsartiklar, städ, städning, kemtekniskt',
		goods: `
			toapapper, toalettpapper, hushållspapper, papper, servett, bakplåtspapper, smörpapper, muffinsform, folie, aluminiumfolie,
			plastfolie, gladpack, fryspåse, plastpåse, papperspåse, brödpåse, dammsugarpåse, soppåse, avfallspåse, sopsäck, kaffefilter,
			tandpetare, diskmedel, maskindiskmedel, disktablett, spolglans, disksvamp, diskborste, disktrasa, trasa, tvättmedel,
			sköljmedel, fläckborttagning, klorin, såpa, medel, rengöring, rengöringsspray, wc-rent, propplösare, skurborste, tvättsvamp, gummihandske,
			städhandske, batteri, glödlampa, lampa, ljus, värmeljus, stearinljus, tändsticka, tändstickor, tändare, tändvätska, grillkol, kol, briketter,
			brikett, tejp, lim, engångstallrik, pappersmugg, pappersallrik, papptallrik, sugrör, grillspett`
	},
	{
		name: 'Barn',
		aliases: 'barnen, bebis, baby, barnartiklar',
		goods: `
			blöja, våtservett, barnmat, välling, ersättning, barngröt, klämmis, fruktpuré, napp, nappflaska, zinksalva, babyolja, haklapp`
	},
	{
		name: 'Djur',
		aliases: 'djurmat, husdjur, katt, hund, katten, hunden',
		goods: `
			kattmat, hundmat, kattsand, kattgodis, hundgodis, tuggben, hundben, hundbajspåse, hundpåse, bajspåse, fågelmat, fågelfrö, djurmat`
	},
	{
		name: 'Frysvaror',
		aliases: 'frysvara, frys, fryst, frysdisk',
		goods: `
			ärta, ärtor, wokgrönsaker, wokmix, fiskpinne, fiskgratäng, pommes, pommes frites, strips, klyftpotatis, potatiskroketter,
			kräfta, pizza, pirog, pirogi, vårrulle, nuggets, kycklingnuggets, färdigrätt, dillkött, glass, isglass, glasstrut, sorbet,
			jerrys, is, isbit, iskub`
	},
	{
		name: 'Godis & snacks',
		aliases: 'godis, snacks, godis och snacks, kakor, kex, sötsaker, fredagsmys',
		goods: `
			godis, lösgodis, smågodis, lördagsgodis, choklad, chokladkaka, mjölkchoklad, chokladask, chokladboll, aladdin, praliner, marabou, daim,
			kexchoklad, lakrits, kola, klubba, klubbor, skumtomte, marshmallow, tuggummi, halspastill, polkagris, marsipangris, chips, snacks, ostbåge, ostbågar,
			ostkrok, popcorn, nachos, dippmix, saltpinne, saltkringla, nöt, nötter, jordnöt, jordnötter, cashewnöt, cashewnötter,
			valnöt, valnötter, hasselnöt, hasselnötter, pistagenöt, pistagenötter, pistage, nötmix, kex, kaka, småkaka, pepparkaka, ballerina, digestive, digestivekex,
			rån, wafers, proteinbar, energibar, snus`
	},
	{
		name: 'Presenter',
		aliases: 'present, julklappar, presenter och blommor, blommor, kalas',
		goods: `
			present, presentkort, julklapp, klapp, blomma, blommor, bukett, blombukett, tulpan, ros, rosor, orkidé, krukväxt, tulpanlök, bok, böcker,
			leksak, lego, pussel, sällskapsspel, gratulationskort, födelsedagskort, grattiskort, julkort, vykort, presentpapper, omslagspapper,
			presentpåse, presentsnöre, snöre, ballong, serpentin, tårtljus`
	}
];

export type Place = { aisle: number; rank: number };

const listed = (text: string) => text.split(',').map((word) => word.replace(/\s+/g, ' ').trim());
const letters = (word: string) => word.toLocaleLowerCase('sv').replace(/[^\p{L}]/gu, '');

/** Alla varor med sin avdelning och ordning där. */
export const goods = AISLES.flatMap(({ goods }, aisle) =>
	listed(goods).map((name, rank) => ({ name, aisle, rank }))
);

const phrases = new Map<string, Place>();
const words = new Map<string, Place>();
for (const { name, aisle, rank } of goods) {
	if (name.includes(' ')) phrases.set(name.split(' ').map(letters).join(' '), { aisle, rank });
	else for (const form of formsOf(letters(name))) if (!words.has(form)) words.set(form, { aisle, rank });
}
// Ett uttryckligt ord går före en gissad böjning av ett annat.
for (const { name, aisle, rank } of goods) if (!name.includes(' ')) words.set(letters(name), { aisle, rank });

// Så korta ord är annars för osäkra i slutet av ett annat.
const SHORT_ENDING = /^\p{L}{3,}(sås|ost|kål|lök|ris|mos|deg|lax|vin|kex|bär|rom)$/u;
const NOT_GOODS = /^(?:frukost|kompost|post|paris)/;

function placeOfWord(word: string) {
	const plain = letters(word);
	if (NOT_GOODS.test(plain)) return;
	const ending = plain.match(SHORT_ENDING)?.[1];
	return lookup(words, plain) ?? (ending ? words.get(ending) : undefined);
}

const aisleIndex = (name: string) => AISLES.findIndex((aisle) => aisle.name === name);
const FRESH = aisleIndex('Frukt & grönt');
const DRY = aisleIndex('Torrvaror');
const MEAT = aisleIndex('Kött & fisk');
const FROZEN = aisleIndex('Frysvaror');

const BUY = /^(?:köpa?|handla|hämta)\s+/i;
// Det som står efter säger inte vad varan är: "mjölk till kaffet", "makrill i tomatsås".
const REST = /\s(?:till|för|från|med|utan|i|på|eller|och|&|\+)\s.*$/i;

/** Var i butiken varan finns, eller undefined om den inte känns igen. */
export function placeOf({ text, unit }: { text: string; unit?: string }): Place | undefined {
	const wanted = text.trim().replace(BUY, '');
	if (TASK_VERB.test(wanted)) return;
	const parts = wanted.replace(REST, '').split(/\s+/).filter((word) => letters(word) && !isUnit(word));
	const plain = parts.map(letters);
	const place = findPlace(plain);
	if (!place) return;
	if (/(?:^|\s)(?:djup)?fryst/i.test(wanted)) return { ...place, aisle: FROZEN };
	const kept = unit === 'burk' || /(?:^|\s)(?:burk|konserverad|torkad|krossad|passerad|inlagd)/i.test(wanted);
	return kept && (place.aisle === FRESH || place.aisle === MEAT) ? { ...place, aisle: DRY } : place;
}

function findPlace(parts: string[]) {
	for (let length = Math.min(3, parts.length); length > 1; length--) {
		for (let i = 0; i + length <= parts.length; i++) {
			const found = phrases.get(parts.slice(i, i + length).join(' '));
			if (found) return found;
		}
	}
	const found = parts.flatMap((word) => placeOfWord(word) ?? []);
	// Sista ordet bestämmer, "tomat soppa", om det inte är en smak: "juice apelsin".
	const last = found.at(-1);
	return last?.aisle === FRESH ? (found.find(({ aisle }) => aisle !== FRESH) ?? last) : last;
}

export const nameOfAisle = (aisle: number) => AISLES[aisle].name;

const names = new Map(
	AISLES.flatMap(({ name, aliases }, aisle) => [name, ...listed(aliases)].map((alias) => [normalize(alias), aisle] as const))
);

/** Avdelningen som en grupp motsvarar, även om den heter "Frukt" eller "Kyl". */
export const aisleNamed = (heading: string) => names.get(normalize(heading));
