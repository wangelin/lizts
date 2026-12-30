import type { Item } from './merge';

/** Det som följer med i en länk. Listan ligger i själva adressen, så ingen server behövs. */
export type Linked = { id: string; title: string; items: Omit<Item, 'id'>[] };

type Row = [text: string, flags: number, amount?: number, unit?: string];

const DONE = 1;
const HEADING = 2;
const SUBGROUP = 4;
// En länk kan komma från vem som helst, så storleken begränsas när den packas upp.
const MAX_LENGTH = 200_000;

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

export async function encode({ id, title, items }: Linked) {
	const rows = items.map(({ text, done, heading, level, amount, unit }): Row => {
		const flags = (done ? DONE : 0) | (heading ? HEADING : 0) | (level ? SUBGROUP : 0);
		if (amount === undefined) return [text, flags];
		return unit ? [text, flags, amount, unit] : [text, flags, amount];
	});
	const json = new TextEncoder().encode(JSON.stringify([id, title, ...rows]));
	const packed = await (await pipe(json, new CompressionStream('deflate-raw'))).arrayBuffer();
	return btoa(String.fromCharCode(...new Uint8Array(packed)))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');
}

/** Ger undefined om länken är trasig, t.ex. avklippt i ett sms. */
export async function decode(data: string): Promise<Linked | undefined> {
	try {
		const binary = atob(data.replaceAll('-', '+').replaceAll('_', '/'));
		const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
		const blob = await pipe(bytes, new DecompressionStream('deflate-raw'));
		const [id, title, ...rows]: [string, string, ...Row[]] = JSON.parse(await blob.text());
		if (typeof id !== 'string' || typeof title !== 'string' || rows.length === 0) return;
		const items = rows.map(([text, flags, amount, unit]) => {
			if (typeof text !== 'string') throw new Error('Fel format');
			return {
				text,
				done: !!(flags & DONE),
				...(flags & HEADING && { heading: true }),
				...(flags & HEADING && flags & SUBGROUP && { level: 1 as const }),
				...(typeof amount === 'number' && amount > 0 && { amount }),
				...(typeof amount === 'number' && typeof unit === 'string' && { unit })
			};
		});
		return { id, title, items };
	} catch {
		return;
	}
}
