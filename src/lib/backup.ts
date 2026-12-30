import type { Item } from './merge';
import type { List } from './sync';

/** Filen läggs upp som vanlig text, eftersom delningsmenyn på Android inte tar emot JSON. */
export function backupFile(lists: List[], now = new Date()) {
	const name = `lizts ${now.toLocaleDateString('sv-SE')}.txt`;
	return new File([JSON.stringify({ app: 'lizts', version: 1, lists })], name, { type: 'text/plain' });
}

const text = (value: unknown): value is string => typeof value === 'string';
const time = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

function toItem(raw: Partial<Item>): Item[] {
	if (!text(raw?.id) || !text(raw.text)) return [];
	const { id, text: name, amount, unit } = raw;
	const item: Item = { id, text: name, done: raw.done === true };
	if (raw.heading === true) item.heading = true;
	if (raw.heading === true && raw.level === 1) item.level = 1;
	if (raw.collapsed === true) item.collapsed = true;
	if (time(amount) && amount! > 0) item.amount = amount;
	if (item.amount && text(unit)) item.unit = unit;
	for (const key of ['at', 'moreAt', 'doneAt'] as const) if (time(raw[key]) !== undefined) item[key] = raw[key];
	return [item];
}

function toList(raw: Partial<List>): List[] {
	if (!text(raw?.id) || !text(raw.title) || !Array.isArray(raw.items)) return [];
	const gone = Object.entries(raw.gone ?? {}).filter(([, at]) => time(at) !== undefined);
	return [
		{
			id: raw.id,
			title: raw.title,
			created: time(raw.created) ?? Date.now(),
			source: text(raw.source) ? raw.source : '',
			items: raw.items.flatMap(toItem),
			titleAt: time(raw.titleAt),
			orderAt: time(raw.orderAt),
			...(gone.length && { gone: Object.fromEntries(gone) }),
			...(typeof raw.counts === 'boolean' && { counts: raw.counts }),
			...(text(raw.sent) && { sent: raw.sent })
		}
	];
}

/** Listorna i en säkerhetskopia, eller undefined om filen är något annat. */
export function readBackup(content: string): List[] | undefined {
	try {
		const data = JSON.parse(content);
		if (data?.app !== 'lizts' || !Array.isArray(data.lists)) return;
		return data.lists.flatMap(toList);
	} catch {
		return;
	}
}
