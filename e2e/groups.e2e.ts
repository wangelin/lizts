import { expect, test, type Phone } from './phone';

const groceries = 'Handla:\nsnus\nblöjor\nFrukt:\näpple\npäron\nMejeri:\nmjölk\nost\nKött:\nkorv';
const start = 'Snus Blöjor FRUKT Äpple Päron MEJERI Mjölk Ost KÖTT Korv';

const row = (phone: Phone, name: string) =>
	phone.page.locator('.sheet li').filter({ has: phone.page.locator(`.handle[aria-label^="Flytta ${name},"]`) });

async function middle(phone: Phone, name: string) {
	const handle = row(phone, name).locator('.handle');
	await handle.scrollIntoViewIfNeeded();
	const box = (await handle.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function drag(phone: Phone, name: string, where: 'över' | 'under', target: string) {
	const { mouse } = phone.page;
	const from = await middle(phone, name);
	const box = (await row(phone, target).boundingBox())!;
	const y = where === 'över' ? box.y + 6 : box.y + box.height - 6;
	await mouse.move(from.x, from.y);
	await mouse.down();
	await mouse.move(from.x, (from.y + y) / 2, { steps: 3 });
	await mouse.move(from.x, y, { steps: 3 });
	// Dragningen ritas om en gång per bildruta.
	await phone.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
	await mouse.up();
}

async function undo(phone: Phone, order = start) {
	await phone.button('Ångra').click();
	await phone.is(order);
}

test('grupper går att fälla ihop och fylla på', async ({ phone }) => {
	await phone.write('Handla:\nblöjor\nFrukt:\n2 äpplen\npäron\nMejeri:\nmjölk\nost');
	await phone.thing('Päron').click();
	await phone.fold('Frukt').click();
	await phone.shows(['Blöjor', 'FRUKT', 'MEJERI', 'Mjölk', 'Ost']);
	await expect(phone.fold('Frukt')).toContainText('1 av 2');
	await phone.page.reload();
	await expect(phone.fold('Frukt')).toHaveAttribute('aria-expanded', 'false');
	// Det som läggs till i en ihopfälld grupp fäller ut den.
	await phone.paste('3 äpplen\nsmör');
	await phone.says('1 ny, 1 fanns redan.');
	await expect(phone.fold('Frukt')).toHaveAttribute('aria-expanded', 'true');
	await phone.button('Lägg till i Mejeri').click();
	await phone.add('fil', 'Lägg till i Mejeri');
	await phone.is('Blöjor Smör FRUKT Äpplen Päron MEJERI Mjölk Ost Fil');
});

test('ny grupp, flytta dit och ta bort gruppen', async ({ phone }) => {
	await phone.write(groceries);
	await phone.button('Ny grupp').click();
	await expect(phone.page.locator('.sheet .edit:focus')).toBeVisible();
	await phone.page.keyboard.type('Barnen');
	await phone.page.keyboard.press('Tab');
	await phone.page.getByLabel('Välj Blöjor').click();
	await phone.page.getByLabel('Flytta valda till').selectOption({ label: 'Barnen' });
	await phone.is('Snus FRUKT Äpple Päron MEJERI Mjölk Ost KÖTT Korv BARNEN Blöjor');
	await phone.button('Ta bort gruppen Mejeri').click();
	await phone.is('Snus Mjölk Ost FRUKT Äpple Päron KÖTT Korv BARNEN Blöjor');
});

test('dra saker, flera saker och hela grupper', async ({ phone }) => {
	await phone.write(groceries);
	await phone.button('Ändra').click();
	await drag(phone, 'Blöjor', 'över', 'Snus');
	await phone.is('Blöjor Snus FRUKT Äpple Päron MEJERI Mjölk Ost KÖTT Korv');
	await phone.says('Blöjor är flyttad.');
	await undo(phone);
	await drag(phone, 'Snus', 'under', 'Mjölk');
	await phone.is('Blöjor FRUKT Äpple Päron MEJERI Mjölk Snus Ost KÖTT Korv');
	await undo(phone);
	for (const name of ['Snus', 'Päron', 'Korv']) await phone.page.getByLabel(`Välj ${name}`).click();
	await drag(phone, 'Päron', 'över', 'Mjölk');
	await phone.is('Blöjor FRUKT Äpple MEJERI Snus Päron Korv Mjölk Ost KÖTT');
	await undo(phone);
	await drag(phone, 'Kött', 'över', 'Frukt');
	await phone.is('Snus Blöjor KÖTT Korv FRUKT Äpple Päron MEJERI Mjölk Ost');
});

test('Escape avbryter en dragning', async ({ phone }) => {
	await phone.write(groceries);
	await phone.button('Ändra').click();
	const from = await middle(phone, 'Snus');
	await phone.page.mouse.move(from.x, from.y);
	await phone.page.mouse.down();
	await phone.page.mouse.move(from.x, from.y + 200, { steps: 4 });
	await phone.page.keyboard.press('Escape');
	await phone.page.mouse.up();
	await phone.is(start);
});

test('undergrupper följer med sin grupp, i text och i länkar', async ({ phone, otherPhone }) => {
	await phone.write(groceries);
	await phone.button('Ändra').click();
	await phone.button('Lägg Mejeri under gruppen ovanför').click();
	const nested = 'Snus Blöjor FRUKT Äpple Päron >MEJERI Mjölk Ost KÖTT Korv';
	await phone.is(nested);
	await drag(phone, 'Frukt', 'under', 'Korv');
	await phone.is('Snus Blöjor KÖTT Korv FRUKT Äpple Päron >MEJERI Mjölk Ost');
	await undo(phone, nested);
	await phone.button('Klar').click();
	await expect(phone.fold('Frukt')).toContainText('0 av 4');
	await phone.fold('Frukt').click();
	await expect(phone.fold('Mejeri')).toHaveCount(0);

	const { text } = await phone.send('Skicka allt');
	expect(text).toContain('Frukt > Mejeri:\n- Mjölk');
	const { url } = await phone.send('Skicka som länk');
	await phone.write(text!);
	await phone.is(nested);
	const other = await otherPhone();
	await other.open(url!);
	await expect(other.page.locator('.heading.sub')).toHaveCount(1);
});

test('flytta med piltangenterna', async ({ phone }) => {
	await phone.write(groceries);
	await phone.button('Ändra').click();
	await row(phone, 'Blöjor').locator('.handle').focus();
	await phone.page.keyboard.press('ArrowUp');
	await phone.is('Blöjor Snus FRUKT Äpple Päron MEJERI Mjölk Ost KÖTT Korv');
	await phone.page.keyboard.press('ArrowDown');
	await phone.page.keyboard.press('ArrowDown');
	await phone.is('Snus FRUKT Blöjor Äpple Päron MEJERI Mjölk Ost KÖTT Korv');
});

test('listan rullar när man drar med fingret mot kanten', async ({ phone, browserName }) => {
	test.skip(browserName !== 'chromium', 'Bara Chromium kan låtsas dra med ett finger.');
	const names = Array.from({ length: 30 }, (_, i) => `sak${String.fromCharCode(97 + (i % 26))}${i > 25 ? 'x' : ''}`);
	await phone.write(names.join('\n'));
	await phone.button('Ändra').click();
	const from = await middle(phone, 'Saka');
	const session = await phone.page.context().newCDPSession(phone.page);
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
		session.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: from.x, y }] });
	await touch('touchStart', from.y);
	for (let y = from.y; y < 835; y += 40) await touch('touchMove', y);
	await touch('touchMove', 835);
	await expect
		.poll(() => phone.page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2))
		.toBe(true);
	await touch('touchEnd');
	await expect.poll(async () => (await phone.order()).split(' ').indexOf('Saka')).toBeGreaterThan(20);
});
