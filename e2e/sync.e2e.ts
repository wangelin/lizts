import { expect, test, type Phone } from './phone';

/** Två telefoner med samma lista. */
async function share(me: Phone, other: () => Promise<Phone>, text: string) {
	await me.write(text);
	const { url } = await me.send('Skicka som länk');
	const her = await other();
	await her.open(url!);
	await expect(her.page.getByText('Listan är sparad.')).toBeVisible();
	return her;
}

async function sendTo(from: Phone, to: Phone) {
	const { url } = await from.send('Skicka ändringarna');
	await to.open(url!);
	await expect(to.page.getByText('Uppdaterad:')).toBeVisible();
}

test('listan går fram och tillbaka utan att bli flera', async ({ phone: me, otherPhone }) => {
	const her = await share(me, otherPhone, 'Mat:\n2 mjölk\nägg\nbröd');
	expect(await her.page.locator('.shared span').innerText()).toBe(await me.page.locator('.shared span').innerText());
	await her.add('smör');
	await her.add('mjölk');
	await her.thing('Ägg').click();
	await me.button('Ta bort Bröd').click();
	await me.add('ost');

	await sendTo(her, me);
	await me.says('Uppdaterad: 1 ny, 1 avbockad, 1 ändrad.');
	await sendTo(me, her);
	await her.says('Uppdaterad: 1 ny, 1 borttagen.');
	const rows = await me.rows();
	expect([...rows].sort()).toEqual(['3 Mjölk', 'Ost', 'Smör', '✓ Ägg'].sort());
	await her.shows(rows);

	let [from, to] = [her, me];
	for (const thing of ['ris', 'te', 'lax']) {
		await from.add(thing);
		await sendTo(from, to);
		await to.shows(await from.rows());
		[from, to] = [to, from];
	}
	expect(await me.stored()).toHaveLength(1);
	expect(await her.stored()).toHaveLength(1);
});

test('samma grupp hos båda blir en grupp', async ({ phone: me, otherPhone }) => {
	const her = await share(me, otherPhone, 'Mat:\nmjölk\nbröd');
	await me.paste('Frukt: äpple, päron');
	await her.paste('Frukt: citron, päron');
	await sendTo(her, me);
	await sendTo(me, her);
	await expect(me.fold('Frukt')).toHaveCount(1);
	for (const name of ['Äpple', 'Päron', 'Citron']) await expect(me.thing(name)).toHaveCount(1);
	await her.shows(await me.rows());
});

test('nytt namn hos den ena och nytt antal hos den andra gäller båda', async ({ phone: me, otherPhone }) => {
	const her = await share(me, otherPhone, 'Mat:\n2 mjölk\nbröd');
	await me.button('Ändra').click();
	await me.page.locator('.sheet .edit').first().fill('2 havremjölk');
	await me.button('Klar').click();
	await her.button('Öka Mjölk').click();
	await sendTo(her, me);
	await me.shows(['3 Havremjölk', 'Bröd']);
	await sendTo(me, her);
	await her.shows(['3 Havremjölk', 'Bröd']);
});

test('ett helt meddelande med länk går att klistra in', async ({ phone: me, otherPhone }) => {
	const her = await share(me, otherPhone, 'Mat:\nmjölk\nbröd');
	await me.add('ost');
	const { text, url } = await me.send('Skicka ändringarna');
	expect(text).toBeUndefined();
	await her.home();
	await her.paste(`Titta här: ${url}`);
	await her.says('Uppdaterad: 1 ny.');
	await her.paste(`Titta här: ${url}`);
	await her.says('Inget nytt i länken.');
});

test('en kopierad länk hittas även när den ligger bredvid texten', async ({ phone: me, otherPhone }) => {
	await me.write('Handla:\nmjölk\nbröd');
	const { url } = await me.send('Skicka som länk');
	for (const text of [undefined, 'Handla (witty-zebra-teal)']) {
		const her = await otherPhone();
		await her.copyLink(url!, text);
		await her.button('Klistra in').click();
		await her.shows(['Mjölk', 'Bröd']);
	}
});

test('bara namnet på en delad lista blir en förklaring och ingen lista', async ({ phone }) => {
	const explains = () => expect(phone.page.getByText('Bara listans namn kom med')).toBeVisible();
	await phone.paste('Handla (witty-zebra-teal)');
	await explains();
	expect(await phone.stored()).toHaveLength(0);
	await phone.write('mjölk');
	await phone.paste('Handla (witty-zebra-teal)');
	await explains();
	await phone.shows(['Mjölk']);
});

test('listan i länken når aldrig servern, och en trasig länk förklaras', async ({ phone: me, otherPhone, server }) => {
	await me.write('hemlig ost\nkex');
	const { url } = await me.send('Skicka som länk');
	if (server) server.state.requests.length = 0;
	const her = await otherPhone();
	await her.open(url!);
	await her.shows(['Hemlig ost', 'Kex']);
	if (server) expect(server.state.requests.filter((path) => path.includes('/d/'))).toEqual([]);
	await her.open(url!.slice(0, -15));
	await expect(her.page.getByText('Länken går inte att läsa')).toBeVisible();
});
