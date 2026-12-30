import { expect, it } from 'vitest';
import { emojiFor } from './emoji';

it.each([
	['Citron', '🍋'], ['Citroner', '🍋'], ['Lättmjölk', '🥛'], ['Vitlök', '🧄'], ['Röd lök', '🧅'],
	['Krossade tomater', '🍅'], ['Passionsfrukter', '🥭'], ['Blomkål', '🥦'], ['Köp mjölk', '🥛'],
	['Ringa mormor', '📞'], ['Ring banken', '🏦'], ['Boka tandläkare', '🦷'], ['Passet', '🛂'],
	['Nycklarna', '🔑'], ['Vattenmelon', '🍉'], ['Te', '🍵']
])('%s får %s', (text, emoji) => {
	expect(emojiFor(text)).toBe(emoji);
});

it.each(['Träningspass', 'Fråga Anna', 'Citron 🍋', 'Möbler', 'Mamma fyller år på fredag', 'Kompost'])(
	'%s får ingen',
	(text) => {
		expect(emojiFor(text)).toBeUndefined();
	}
);
