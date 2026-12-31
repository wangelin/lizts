import { expect, test } from './phone';

test('magisk sortering lägger varorna i butikens ordning och går att ångra', async ({ phone, otherPhone }) => {
	await phone.write('glass\nskruvmejsel\nmjölk\nbananer\ngodis\näpplen');
	const before = await phone.rows();
	const sorted = ['Skruvmejsel', 'FRUKT & GRÖNT', 'Äpplen', 'Bananer', 'MEJERI', 'Mjölk', 'FRYSVAROR', 'Glass', 'GODIS & SNACKS', 'Godis'];
	await phone.button('Magisk sortering').click();
	await phone.says('Sorterad efter butiken. En sak känns inte igen och ligger överst.');
	await phone.shows(sorted);
	await expect(phone.button('Magisk sortering')).toHaveCount(0);

	// Rutan ligger kvar längre än andra, så att man hinner titta igenom listan.
	await phone.page.waitForTimeout(11_000);
	await phone.button('Ångra').click();
	await phone.shows(before);

	await phone.button('Magisk sortering').click();
	await phone.add('päron');
	await phone.button('Magisk sortering').click();
	await phone.shows([...sorted.slice(0, 3), 'Päron', ...sorted.slice(3)]);

	// Avdelningarna följer med både som text och som länk.
	const { text } = await phone.send('Skicka allt');
	const { url } = await phone.send('Skicka som länk');
	const rows = await phone.rows();
	const other = await otherPhone();
	await other.write(text!);
	await other.shows(rows);
	await other.open(url!);
	await other.shows(rows);
});

test('sorteringen erbjuds bara när det finns varor', async ({ phone }) => {
	await phone.write('Glöm inte att ringa banken, boka tandläkare och förnya passet');
	await expect(phone.button('Magisk sortering')).toHaveCount(0);
});
