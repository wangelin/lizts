import { linkIn } from './link';

/** En kopierad länk ligger ibland bara som adress, eller i en egen del bredvid texten. */
const TYPES = ['text/plain', 'text/uri-list', 'text/html'];

/** Delen med en länk till en lista om det finns någon, annars den vanliga texten. */
const pick = (parts: { type: string; text: string }[]) =>
	(parts.find(({ text }) => linkIn(text)) ?? parts.find(({ type, text }) => type === 'text/plain' && text))?.text ?? '';

export const canRead = typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

/** Texten i urklipp. Kastar ett fel om webbläsaren inte släpper fram den. */
export async function readClipboard() {
	const { clipboard } = navigator;
	if (typeof clipboard.read !== 'function') return clipboard.readText();
	try {
		const parts = [];
		for (const item of await clipboard.read()) {
			for (const type of TYPES.filter((type) => item.types.includes(type))) {
				parts.push({ type, text: await (await item.getType(type)).text() });
			}
		}
		return pick(parts);
	} catch (error) {
		if ((error as Error).name === 'NotAllowedError') throw error;
		return clipboard.readText();
	}
}

/** Texten i det som klistras in med tangentbordet eller telefonens egen meny. */
export const pastedText = ({ clipboardData }: ClipboardEvent) =>
	pick(TYPES.map((type) => ({ type, text: clipboardData?.getData(type) ?? '' })));
