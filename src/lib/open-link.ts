import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { linkIn } from './link';

/** Öppnar listan om texten innehåller en länk till en. Behövs i appen på hemskärmen, dit länkar inte leder. */
export function openLink(text: string) {
	const data = linkIn(text);
	if (data) goto(resolve('/d/[data]', { data }));
	return !!data;
}
