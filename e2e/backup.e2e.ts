import { readFile } from 'node:fs/promises';
import { expect, test, type Phone } from './phone';

async function backup(phone: Phone) {
	await phone.home();
	// Som på en dator, där filen laddas ner i stället för att delas.
	await phone.page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
	const download = phone.page.waitForEvent('download');
	await expect(phone.button('Säkerhetskopiera alla')).toBeHidden();
	await phone.openSettings();
	await phone.button('Säkerhetskopiera alla').click();
	const file = await download;
	return { name: file.suggestedFilename(), mimeType: 'text/plain', buffer: await readFile(await file.path()) };
}

const restore = (phone: Phone, file: { name: string; mimeType: string; buffer: Buffer }) =>
	phone.page.getByLabel('Återställ från kopia').setInputFiles(file);

test('alla listor går att få tillbaka på en tom telefon', async ({ phone, otherPhone }) => {
	await phone.write('Packlista\npass\nladdare');
	await phone.write('Mat:\n2 mjölk\nFrukt:\näpple');
	await phone.thing('Äpple').click();
	const file = await backup(phone);
	expect(file.name).toMatch(/^lizts-\d{4}-\d\d-\d\d\.txt$/);

	const empty = await otherPhone();
	await empty.openSettings();
	await expect(empty.button('Säkerhetskopiera alla')).toHaveCount(0);
	await restore(empty, file);
	await empty.says('2 listor är återställda.');
	expect(await empty.stored()).toEqual(await phone.stored());
	await empty.page.locator('li a', { hasText: 'Mat' }).click();
	await empty.shows(await (await phone.page.goBack(), phone.rows()));
});

test('en gammal kopia tar inte bort det som är nyare', async ({ phone }) => {
	await phone.write('Mat:\nmjölk\nbröd');
	const file = await backup(phone);
	await phone.page.locator('li a').click();
	await phone.add('ost');
	await phone.button('Öka Mjölk').click();
	await phone.home();
	await phone.openSettings();
	await restore(phone, file);
	await phone.says('1 lista är återställd.');
	expect(await phone.stored()).toHaveLength(1);
	await phone.page.locator('li a').click();
	await phone.shows(['2 Mjölk', 'Bröd', 'Ost']);
});

test('en annan fil ändrar ingenting', async ({ phone }) => {
	await phone.write('mjölk\nbröd');
	await phone.home();
	await phone.openSettings();
	const before = await phone.stored();
	await restore(phone, { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('mjölk') });
	await phone.says('Det där är ingen säkerhetskopia från Lizts.');
	expect(await phone.stored()).toEqual(before);
});
