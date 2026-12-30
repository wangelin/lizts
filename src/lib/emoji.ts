import { formsOf, lookup } from './words';

const THINGS = `
🥛 mjölk fil yoghurt kvarg grädde
🧈 smör margarin
🧀 ost halloumi fetaost mozzarella
🥚 ägg
🍞 bröd limpa fralla toast
🥖 baguette
🥐 croissant bulle
🎂 tårta födelsedag
🍰 kaka
🍪 kex småkaka
🥩 kött köttfärs färs biff fläskfilé kotlett
🥓 bacon skinka
🌭 korv falukorv
🍗 kyckling
🐟 fisk lax torsk sill tonfisk
🦐 räka
🥔 potatis
🧅 lök
🧄 vitlök
🥕 morot morötter
🍅 tomat ketchup
🥒 gurka zucchini squash
🫑 paprika
🥬 sallad spenat ruccola kål
🥦 broccoli blomkål
🍆 aubergine
🥑 avokado avocado
🌽 majs majskolv
🍄 svamp champinjon
🌶️ chili
🌿 persilja dill basilika koriander timjan krydda
🍎 äpple
🍐 päron
🍌 banan
🍊 apelsin clementin mandarin
🍋 citron lime
🍇 druva vindruva
🍈 melon
🍉 vattenmelon
🥭 mango passionsfrukt
🍍 ananas
🥝 kiwi
🍑 persika nektarin
🍓 jordgubbe sylt
🫐 blåbär
🍒 körsbär
🥥 kokosmjölk kokos
🫒 oliv olja olivolja
🍝 pasta spaghetti makaron
🍜 nudel
🍚 ris
🌾 mjöl vetemjöl havregryn
🥣 müsli gröt soppa granola
🧂 salt
🍯 honung
☕ kaffe
🍵 te
🧃 juice saft
🥤 läsk cola
💧 vatten
🍺 öl
🍷 vin
🍦 glass
🍬 godis
🍫 choklad
🍿 popcorn
🥜 nöt nötter
🍕 pizza
🌮 taco tacos tortilla
🧻 toapapper toalettpapper hushållspapper
🧼 tvål diskmedel tvättmedel schampo balsam
🪥 tandborste tandkräm
👶 blöja välling barnmat
🩹 plåster
💊 alvedon ipren medicin recept
🔋 batteri batterier
💡 glödlampa lampa
🕯️ värmeljus stearinljus
🐱 kattmat kattsand katt
🐶 hundmat hund
💐 blomma blommor bukett
🎁 present julklapp
📦 paket
🔑 nyckel
🛂 pass
🎫 biljett
🔌 laddare
👓 glasögon
🧦 strumpa
👕 tröja t-shirt
👟 sko
☂️ paraply
🩱 badkläder baddräkt badbyxor
🧴 solkräm
📚 bok böcker
🦷 tandläkare
🩺 läkare vårdcentral
💇 frisör
🏦 bank
🧾 räkning kvitto faktura
🚗 bil
🚲 cykel
🗑️ sopor soppåse
`;

const TASKS = `
📞 ring ringa
✉️ maila mejla skicka
💳 betala swisha
🧹 städa dammsug dammsuga
🧺 tvätta tvätten
🍽️ diska
🪴 vattna
📅 boka möte
🛒 handla
🏋️ träna träning
`;

const parse = (table: string) =>
	table
		.trim()
		.split('\n')
		.map((row) => row.split(' '));

const things = new Map(
	parse(THINGS).flatMap(([emoji, ...words]) =>
		words.flatMap(formsOf).map((form) => [form, emoji] as const)
	)
);
// Ett uttryckligt ord går före en gissad böjning av ett annat.
for (const [emoji, ...words] of parse(THINGS)) for (const word of words) things.set(word, emoji);

const tasks = new Map(
	parse(TASKS).flatMap(([emoji, ...words]) => words.map((word) => [word, emoji] as const))
);

// Slutar som något annat än det är: "träningspass" är inget pass.
const MISLEADING = /.(?:pass|paket|bank|present)$/i;

/** En passande emoji, eller undefined. Visas bara, den sparas och skickas aldrig. */
export function emojiFor(text: string) {
	if (/\p{Extended_Pictographic}/u.test(text)) return;
	const words = text.split(/\s+/);
	for (const word of words) {
		const found = MISLEADING.test(word) ? undefined : lookup(things, word);
		if (found) return found;
	}
	for (const word of words) {
		const found = tasks.get(word.toLocaleLowerCase('sv').replace(/[^\p{L}]/gu, ''));
		if (found) return found;
	}
}
