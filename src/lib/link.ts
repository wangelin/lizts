import type { Item } from './merge';
import type { Synced } from './sync';

/*
 * En länk innehåller hela listan, så ingen server behövs. Tiderna räknas från när listan skapades,
 * för att länken ska bli kort. 0 betyder att något inte ändrats.
 */
type Row = [id: string, text: string, flags: number, at: number, doneAt: number, amount?: number | null, unit?: string | null, moreAt?: number];
type Packed = [2, string, string, number, number, number, [string, number][], ...Row[]];

const DONE = 1;
const HEADING = 2;
const SUBGROUP = 4;
// En länk kan komma från vem som helst, så storleken begränsas när den packas upp.
const MAX_LENGTH = 200_000;

/** Listdatan i en text med en länk i, t.ex. ett helt sms. */
export const linkIn = (text: string) => text.match(/#\/d\/([\w-]+)/)?.[1];

async function pipe(bytes: Uint8Array<ArrayBuffer>, transform: CompressionStream | DecompressionStream) {
	const reader = new Blob([bytes]).stream().pipeThrough(transform).getReader();
	const chunks: BlobPart[] = [];
	let length = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return new Blob(chunks);
		length += value.length;
		if (length > MAX_LENGTH) throw new Error('För stor lista');
		chunks.push(value);
	}
}

export async function encode({ id, title, created, titleAt, orderAt, gone, items }: Synced) {
	const base = Math.floor(created / 1000) - 1;
	const pack = (time?: number) => (time ? time - base : 0);
	const rows = items.map((item): Row => {
		const { amount, unit } = item;
		const flags = (item.done ? DONE : 0) | (item.heading ? HEADING : 0) | (item.level ? SUBGROUP : 0);
		const row = [item.id, item.text, flags, pack(item.at), pack(item.doneAt)] as const;
		if (item.moreAt !== undefined) return [...row, amount ?? null, unit ?? null, pack(item.moreAt)];
		if (amount === undefined) return [...row];
		return unit ? [...row, amount, unit] : [...row, amount];
	});
	const removed = Object.entries(gone ?? {}).map(([id, time]): [string, number] => [id, pack(time)]);
	const packed: Packed = [2, id, title, base, pack(titleAt), pack(orderAt), removed, ...rows];
	const json = new TextEncoder().encode(JSON.stringify(packed));
	const bytes = await (await pipe(json, new CompressionStream('deflate-raw'))).arrayBuffer();
	return btoa(String.fromCharCode(...new Uint8Array(bytes)))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');
}

function check<T extends 'string' | 'number'>(value: unknown, type: T) {
	if (typeof value !== type || (type === 'number' && !Number.isFinite(value))) throw new Error('Fel format');
	return value as T extends 'string' ? string : number;
}

function toItem(id: string, text: unknown, flags: number, amount?: unknown, unit?: unknown): Item {
	return {
		id,
		text: check(text, 'string'),
		done: !!(flags & DONE),
		...(flags & HEADING && { heading: true }),
		...(flags & HEADING && flags & SUBGROUP && { level: 1 as const }),
		...(typeof amount === 'number' && amount > 0 && { amount }),
		...(typeof amount === 'number' && typeof unit === 'string' && { unit })
	};
}

/** Den första sortens länkar saknade id och tider. De blir en egen kopia hos mottagaren. */
function decodeFirst([id, title, ...rows]: [string, string, ...[string, number, number?, string?][]]): Synced {
	return {
		id: `${check(id, 'string')}-kopia`,
		title: check(title, 'string'),
		created: Date.now(),
		items: rows.map(([text, flags, amount, unit], i) => toItem(`i${i}`, text, flags, amount, unit))
	};
}

/** Ger undefined om länken är trasig, t.ex. avklippt i ett sms. */
export async function decode(data: string): Promise<Synced | undefined> {
	try {
		const binary = atob(data.replaceAll('-', '+').replaceAll('_', '/'));
		const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
		const json = JSON.parse(await (await pipe(bytes, new DecompressionStream('deflate-raw'))).text());
		if (json[0] !== 2) return json.length > 2 ? decodeFirst(json) : undefined;

		const [, id, title, base, titleAt, orderAt, removed, ...rows] = json as Packed;
		const unpack = (time: number) => (check(time, 'number') ? time + check(base, 'number') : undefined);
		const items = rows.map(([id, text, flags, at, doneAt, amount, unit, moreAt]) => ({
			...toItem(check(id, 'string'), text, flags, amount, unit),
			at: unpack(at),
			doneAt: unpack(doneAt),
			...(moreAt !== undefined && { moreAt: unpack(moreAt) ?? 0 })
		}));
		if (new Set(items.map((item) => item.id)).size !== items.length) return;
		return {
			id: check(id, 'string'),
			title: check(title, 'string'),
			created: (base + 1) * 1000,
			titleAt: unpack(titleAt),
			orderAt: unpack(orderAt),
			gone: Object.fromEntries(removed.map(([id, time]) => [check(id, 'string'), unpack(time) ?? 0])),
			items
		};
	} catch {
		return;
	}
}
