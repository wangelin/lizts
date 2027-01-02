import { expect, test } from './phone';

test('ett inklistrat sms blir en lista som går att bocka av', async ({ phone }) => {
	await phone.paste('Hej! Kan du köpa mjölk, ägg, 1,5 kg potatis och bröd? Kram');
	await phone.shows(['Mjölk', 'Ägg', '1,5 kg Potatis', 'Bröd']);
	await phone.thing('Mjölk').click();
	await phone.page.reload();
	await phone.shows(['✓ Mjölk', 'Ägg', '1,5 kg Potatis', 'Bröd']);
});

test('text utan kommatecken delas upp och får emojis', async ({ phone }) => {
	await phone.write('kan du köpa ägg mjölk och bröd');
	await phone.shows(['Ägg', 'Mjölk', 'Bröd']);
	await expect(phone.page.locator('.emoji')).toHaveText(['🥚', '🥛', '🍞']);
	await phone.add('2 citroner röd lök batterier');
	await phone.says('3 nya.');
});

test('en tom lista går att namnge och fylla på', async ({ phone }) => {
	const title = phone.page.getByLabel('Listans namn');
	const field = phone.page.getByLabel('Lägg till på listan');
	await phone.button('Börja med en tom lista').click();
	await expect(title).toBeFocused();
	await expect(title).toHaveValue(/^Lista \d/);
	await phone.says('Listan sparas när du börjar skriva.');
	// Det föreslagna namnet är markerat, så det räcker att skriva.
	await phone.page.keyboard.type('Semester');
	await phone.page.keyboard.press('Enter');
	await expect(field).toBeFocused();
	await phone.page.keyboard.type('pass');
	await phone.page.keyboard.press('Enter');
	await expect(phone.page.locator('h1')).toHaveText('Semester');
	await expect(field).toBeFocused();
	await phone.page.keyboard.type('solkräm');
	await phone.page.keyboard.press('Enter');
	await phone.shows(['Pass', 'Solkräm']);
	await phone.page.reload();
	await expect(phone.page.locator('h1')).toHaveText('Semester');
	await phone.shows(['Pass', 'Solkräm']);
});

test('en tom lista sparas först när något ändras', async ({ phone }) => {
	const title = phone.page.getByLabel('Listans namn');
	const titles = async () => (await phone.stored()).map((list) => list.title);
	const cancel = phone.page.getByRole('link', { name: 'Avbryt' });
	const start = async () => {
		await phone.button('Börja med en tom lista').click();
		await expect(title).toHaveValue(/^Lista \d/);
	};
	await start();
	await phone.says('Listan sparas när du börjar skriva.');
	expect(await titles()).toEqual([]);
	// Den tål en omladdning, men sparas inte för det.
	await phone.page.reload();
	await expect(title).toHaveValue(/^Lista \d/);
	await cancel.click();
	await expect(phone.button('Börja med en tom lista')).toBeVisible();
	await expect(phone.page.getByText('Dina listor')).toHaveCount(0);
	expect(await titles()).toEqual([]);

	// Ett namn räcker för att den ska sparas, men inte om det tas bort igen.
	await start();
	await title.fill('Jul');
	await expect(cancel).toHaveCount(0);
	expect(await titles()).toEqual(['Jul']);
	await title.fill('');
	await title.blur();
	await expect(title).toHaveValue(/^Lista \d/);
	await expect(cancel).toBeVisible();
	expect(await titles()).toEqual([]);

	// Samma sak om en lista sparas i en annan flik medan den nya är öppen.
	const other = await phone.page.context().newPage();
	await other.goto(phone.url);
	await other.getByRole('textbox').fill('mjölk');
	await other.getByRole('button', { name: 'Gör en lista' }).click();
	await expect(other.getByText('Mjölk', { exact: true })).toBeVisible();
	await phone.add('pass');
	await phone.shows(['Pass']);
	await phone.page.reload();
	await phone.shows(['Pass']);
	expect(await titles()).toHaveLength(2);
});

test('det som klistras in i en tom lista blir som i en ny', async ({ phone }) => {
	const title = phone.page.getByLabel('Listans namn');
	await phone.button('Börja med en tom lista').click();
	await expect(title).toBeFocused();
	await phone.pasteKey('Packlista\npass\nladdare');
	await expect(phone.page.locator('h1')).toHaveText('Packlista');
	await phone.shows(['Pass', 'Laddare']);
	await phone.button('Ångra').click();
	await expect(title).toHaveValue(/^Lista \d/);
	// Har listan fått ett eget namn behåller den det.
	await title.fill('Handla');
	await phone.paste('mjölk\nägg');
	await expect(phone.page.locator('h1')).toHaveText('Handla');
	await phone.shows(['Mjölk', 'Ägg']);
});

test('klistra in direkt på startsidan', async ({ phone }) => {
	await phone.pasteKey('Packlista\npass\nladdare');
	await expect(phone.page.locator('h1')).toHaveText('Packlista');
	await phone.shows(['Pass', 'Laddare']);
});

test('en annan lista slås ihop och antalen räknas upp', async ({ phone }) => {
	await phone.write('mjölk\n6 ägg\npassionsfrukt 2\n500 g köttfärs\nbröd\nring mormor');
	const before = ['Mjölk', '6 Ägg', '2 Passionsfrukt', '500 g Köttfärs', 'Bröd', 'Ring mormor'];
	await phone.shows(before);
	await phone.paste('Mammas lista:\n- 2 mjölk\n- ägg x6\n- 1 kg köttfärs\n- smör\n- 3 passionsfrukter');
	await phone.says('1 ny, 4 fanns redan.');
	await phone.shows(['3 Mjölk', '12 Ägg', '5 Passionsfrukter', '1,5 kg Köttfärs', 'Bröd', 'Ring mormor', 'Smör']);
	await phone.button('Ångra').click();
	await phone.shows(before);
});

test('en rubrik som klistras in blir en grupp, men inte listans namn', async ({ phone }) => {
	await phone.write('Mat:\nmjölk\nbröd');
	await phone.paste('Frukt: äpple, päron');
	await phone.is('Mjölk Bröd FRUKT Äpple Päron');
	await phone.paste('Handla:\nris');
	await phone.paste('Mat:\nte');
	await expect(phone.thing('Te')).toBeVisible();
	expect((await phone.stored())[0].items.filter((item) => item.heading)).toHaveLength(1);
});

test('ändra antal, byta namn och ta bort', async ({ phone }) => {
	await phone.write('2 mjölk\nägg\nbröd\nring mormor');
	await phone.button('Öka Mjölk').click();
	await phone.shows(['3 Mjölk', 'Ägg', 'Bröd', 'Ring mormor']);
	await phone.button('Minska Mjölk').click();
	await phone.button('Minska Mjölk').click();
	await phone.shows(['Mjölk', 'Ägg', 'Bröd', 'Ring mormor']);
	await expect(phone.button('Öka Ring mormor')).toHaveCount(0);
	await phone.button('Ta bort Mjölk').click();
	await phone.shows(['Ägg', 'Bröd', 'Ring mormor']);
	await phone.button('Ångra').click();
	await phone.button('Ändra').click();
	await phone.page.locator('.sheet .edit').nth(2).fill('4 st frallor');
	await phone.button('Klar').click();
	await phone.add('frallor 2');
	await phone.shows(['Mjölk', 'Ägg', '6 Frallor', 'Ring mormor']);
});

test('en lista med saker att komma ihåg har inga antal', async ({ phone }) => {
	await phone.write('Glöm inte att ringa banken, boka tandläkare, förnya passet och gratta mamma');
	await expect(phone.page.locator('h1')).toHaveText('Kom ihåg');
	await phone.shows(['Ringa banken', 'Boka tandläkare', 'Förnya passet', 'Gratta mamma']);
	await expect(phone.page.locator('[aria-label^="Öka"]')).toHaveCount(0);
	await expect(phone.setting('Visa plus och minus')).toBeHidden();
	await phone.openSettings();
	await phone.setting('Visa plus och minus').click();
	await expect(phone.setting('Visa plus och minus')).toBeChecked();
	await phone.add('passfoto');
	await expect(phone.button('Öka Passfoto')).toBeVisible();
});

test('markera alla och avmarkera alla går att ångra', async ({ phone }) => {
	const checked = phone.page.locator('.sheet :checked');
	await phone.write('mjölk\nägg\nbröd');
	await phone.thing('Ägg').click();
	await phone.button('Markera alla').click();
	await expect(checked).toHaveCount(3);
	await phone.says('Allt är avbockat.');
	await phone.button('Ångra').click();
	await expect(checked).toHaveCount(1);
	await phone.button('Avmarkera alla').click();
	await expect(checked).toHaveCount(0);
});

test('det avbockade går att dölja, och det gäller även nästa lista', async ({ phone }) => {
	await phone.write('mjölk\nägg\nFrukt:\näpple\npäron');
	await phone.thing('Mjölk').click();
	await phone.openSettings();
	await phone.setting('Dölj avbockade').check();
	await phone.shows(['Ägg', 'FRUKT', 'Äpple', 'Päron']);
	// Ett feltryck går att ta tillbaka innan raden försvinner.
	await phone.thing('Ägg').click();
	await phone.thing('Ägg').click();
	await phone.thing('Äpple').click();
	await phone.shows(['Ägg', 'FRUKT', '✓ Äpple', 'Päron']);
	await phone.shows(['Ägg', 'FRUKT', 'Päron']);
	// En färdig grupp försvinner helt, och en vara som behövs igen syns.
	await phone.thing('Päron').click();
	await phone.shows(['Ägg']);
	await phone.add('mjölk');
	await phone.shows(['Ägg', 'Mjölk']);
	await phone.page.reload();
	await phone.shows(['Ägg', 'Mjölk']);
	await phone.openSettings();
	await phone.setting('Dölj avbockade').uncheck();
	await expect(phone.page.locator('.sheet :checked')).toHaveCount(3);

	await phone.setting('Dölj avbockade').check();
	await phone.write('ris\nte');
	await phone.thing('Te').click();
	await phone.shows(['Ris']);
	await phone.button('Markera alla').click();
	await phone.says('Allt är avbockat.');
	await phone.shows([]);
	await phone.button('Ångra').click();
	await phone.shows(['Ris']);
});

test('det avbockade kan hamna längst ned, utan att listan ändras', async ({ phone }) => {
	await phone.write('mjölk\nägg\nbröd\nFrukt:\näpple\nKött:\nkorv\nbiff');
	await phone.openSettings();
	await phone.setting('Avbockat längst ned').check();
	const order = await phone.order();
	await phone.thing('Mjölk').click();
	await phone.thing('Äpple').click();
	await phone.thing('Korv').click();
	// Raderna rör sig inte förrän man pausar.
	await phone.shows(['✓ Mjölk', 'Ägg', 'Bröd', 'FRUKT', '✓ Äpple', 'KÖTT', '✓ Korv', 'Biff']);
	const sorted = ['Ägg', 'Bröd', '✓ Mjölk', 'KÖTT', 'Biff', '✓ Korv', 'FRUKT', '✓ Äpple'];
	await phone.shows(sorted);
	expect(await phone.order()).toBe(order);
	await phone.page.reload();
	await phone.shows(sorted);
	// Bockas en sak tillbaka hamnar den där den låg.
	await phone.thing('Mjölk').click();
	await phone.shows(['Mjölk', 'Ägg', 'Bröd', 'KÖTT', 'Biff', '✓ Korv', 'FRUKT', '✓ Äpple']);
});

test('klara grupper kan fällas ihop av sig själva', async ({ phone }) => {
	await phone.write('snus\nFrukt:\näpple\npäron\nKött:\nkorv\nbiff');
	await phone.thing('Korv').click();
	await phone.openSettings();
	await phone.setting('Fäll ihop klara grupper').check();
	await phone.thing('Äpple').click();
	await phone.thing('Päron').click();
	// Gruppen ligger kvar en stund, så att ett feltryck går att ta tillbaka.
	await expect(phone.fold('Frukt')).toHaveAttribute('aria-expanded', 'true');
	const folded = ['Snus', 'FRUKT', 'KÖTT', '✓ Korv', 'Biff'];
	await phone.shows(folded);
	await expect(phone.fold('Frukt')).toContainText('Klar');
	await phone.page.reload();
	await phone.shows(folded);

	// Den går att öppna för hand, och fälls ihop igen nästa gång den blir klar.
	await phone.fold('Frukt').click();
	const open = ['Snus', 'FRUKT', '✓ Äpple', '✓ Päron', 'KÖTT', '✓ Korv', 'Biff'];
	await phone.shows(open);
	await phone.page.waitForTimeout(1500);
	await phone.shows(open);
	await phone.fold('Frukt').click();
	await phone.shows(folded);
	await phone.fold('Frukt').click();
	await phone.thing('Päron').click();
	await phone.page.waitForTimeout(1500);
	await phone.shows(['Snus', 'FRUKT', '✓ Äpple', 'Päron', 'KÖTT', '✓ Korv', 'Biff']);
	await phone.thing('Päron').click();
	await phone.shows(folded);

	// Behövs något igen öppnas den av sig själv.
	await phone.button('Lägg till i Frukt').click();
	await phone.add('kiwi', 'Lägg till i Frukt');
	await phone.shows(['Snus', 'FRUKT', '✓ Äpple', '✓ Päron', 'Kiwi', 'KÖTT', '✓ Korv', 'Biff']);
	await phone.button('Markera alla').click();
	await phone.fold('Kött').click();
	await phone.button('Avmarkera alla').click();
	await phone.shows(['Snus', 'FRUKT', 'Äpple', 'Päron', 'Kiwi', 'KÖTT', 'Korv', 'Biff']);
});

test('en grupp fälls inte ihop förrän undergrupperna också är klara', async ({ phone }) => {
	await phone.write('Mat > Frukt:\näpple\nMat > Kött:\nkorv\nAnnat:\nsnus');
	await phone.openSettings();
	await phone.setting('Fäll ihop klara grupper').check();
	await phone.thing('Äpple').click();
	await phone.shows(['MAT', 'FRUKT', 'KÖTT', 'Korv', 'ANNAT', 'Snus']);
	await phone.thing('Korv').click();
	await phone.shows(['MAT', 'ANNAT', 'Snus']);
	await phone.setting('Fäll ihop klara grupper').uncheck();
	await phone.shows(['MAT', 'FRUKT', '✓ Äpple', 'KÖTT', '✓ Korv', 'ANNAT', 'Snus']);
});

test('ångra-rutan går att stänga och försvinner annars av sig själv', async ({ phone }) => {
	const undo = phone.button('Ångra');
	await phone.write('mjölk\nägg\nbröd');
	await phone.button('Ta bort Mjölk').click();
	await expect(undo).toBeVisible();
	await phone.button('Stäng meddelandet').click();
	await expect(undo).toHaveCount(0);
	await phone.shows(['Ägg', 'Bröd']);
	await phone.button('Ta bort Ägg').click();
	await expect(undo).toBeVisible();
	await expect(undo).toHaveCount(0, { timeout: 13_000 });
	await phone.home();
	await phone.page.getByRole('button', { name: /^Radera / }).click();
	await expect(undo).toBeVisible();
	await phone.button('Stäng meddelandet').click();
	await expect(undo).toHaveCount(0);
});

test('en raderad lista går att få tillbaka', async ({ phone }) => {
	await phone.write('Packlista\npass\nladdare');
	await phone.home();
	const list = phone.page.locator('li .title', { hasText: 'Packlista' });
	await phone.button('Radera Packlista').click();
	await expect(list).toHaveCount(0);
	await phone.button('Ångra').click();
	await expect(list).toBeVisible();
});

test('skicka allt eller bara det som är kvar', async ({ phone }) => {
	await phone.write('kan du köpa ägg mjölk och bröd');
	await expect(phone.button('Skicka det som är kvar')).toHaveCount(0);
	await phone.thing('Mjölk').click();
	expect((await phone.send('Skicka det som är kvar')).text).toBe('Handla:\n- Ägg\n- Bröd');
	const { text } = await phone.send('Skicka allt');
	expect(text).toBe('Handla:\n- Ägg\n✓ Mjölk\n- Bröd');
	await phone.write(text!);
	await phone.shows(['Ägg', '✓ Mjölk', 'Bröd']);
});

test('allt får plats på en smal skärm', async ({ phone }) => {
	await phone.page.setViewportSize({ width: 320, height: 640 });
	await phone.fits();
	await phone.write('en väldigt lång sak som garanterat måste brytas över flera rader\nFrukt:\n12 äpplen\npäron');
	await phone.fits();
	await phone.button('Ändra').click();
	await phone.page.getByLabel('Välj Päron').click();
	await phone.fits();
});

test('en okänd adress säger att listan inte finns', async ({ phone }) => {
	await phone.open(`${phone.url}#/l/finnsinte`);
	await expect(phone.page.getByText('Listan finns inte').first()).toBeVisible();
});
