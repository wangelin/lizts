import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { isOnlyName } from './code';
import { linkIn } from './link';
import { lists } from './lists.svelte';

/**
 * Öppnar listan om texten innehåller en länk till en. Behövs i appen på hemskärmen, dit länkar inte leder.
 * Kom bara namnet med och inte länken förklaras det med `say`, i stället för att namnet blir en sak på listan.
 */
export function openLink(text: string, say: (message: string) => void) {
	const data = linkIn(text);
	if (data) {
		goto(resolve('/d/[data]', { data }));
		return true;
	}
	if (!isOnlyName(text)) return false;
	lists.undo = undefined;
	say('Bara listans namn kom med, inte länken. Håll fingret på själva länken i meddelandet och välj Kopiera.');
	return true;
}
