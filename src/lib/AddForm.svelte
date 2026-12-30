<script lang="ts">
	import { untrack } from 'svelte';
	import { canRead, pastedText, readClipboard } from './clipboard';
	import { lists, type List } from './lists.svelte.ts';
	import type { Item } from './merge';
	import { openLink } from './open-link';

	let {
		list,
		group,
		hint = $bindable()
	}: {
		list: List;
		/** Rubriken att lägga till under. Utan den hamnar det utanför grupperna. */
		group?: Item;
		hint: string;
	} = $props();

	let text = $state('');
	const where = $derived(group ? `Lägg till i ${group.text}` : 'Lägg till');
	const say = (message: string) => (hint = message);

	// Fältet i en grupp öppnas med plusknappen, och då ska det gå att skriva direkt.
	function focusInGroup(input: HTMLInputElement) {
		if (untrack(() => group)) input.focus();
	}

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		hint = '';
		if (text.trim()) {
			if (openLink(text, say) || lists.add(list, text, group)) text = '';
			return;
		}
		if (!canRead) return;
		try {
			const pasted = await readClipboard();
			if (!openLink(pasted, say) && !lists.add(list, pasted, group)) {
				hint = 'Det finns ingen text att klistra in. Kopiera listan först.';
			}
		} catch {
			hint = 'Webbläsaren gav inte tillgång till urklipp. Håll fingret i fältet och välj Klistra in.';
		}
	}

	// Ett enradsfält slår ihop raderna, så flera rader läggs till direkt i stället.
	function onpaste(event: ClipboardEvent) {
		const pasted = pastedText(event);
		if (openLink(pasted, say)) return event.preventDefault();
		if (text.trim() || !pasted.trim().includes('\n')) return;
		if (lists.add(list, pasted, group)) event.preventDefault();
	}
</script>

<form {onsubmit}>
	<input
		aria-label={group ? where : 'Lägg till på listan'}
		placeholder={where}
		enterkeyhint="done"
		autocomplete="off"
		bind:value={text}
		{onpaste}
		{@attach focusInGroup}
	/>
	{#if text.trim()}
		<button class="quiet">Lägg till</button>
	{:else if canRead}
		<button class="quiet">Klistra in</button>
	{/if}
</form>

<style>
	form {
		display: flex;
		align-items: stretch;
		min-height: 3.5rem;
		padding-left: var(--gutter);
		border-bottom: 1px solid var(--rule);
	}

	input {
		flex: 1;
		width: 100%;
		min-width: 0;
		padding: 0 0.5rem 0 1rem;
		border: 0;
		border-radius: 0;
		background: none;
		text-overflow: ellipsis;
	}

	input:focus-visible {
		outline-offset: -3px;
	}

	input::placeholder {
		color: var(--faded);
		opacity: 1;
	}

	button {
		flex: none;
		align-self: center;
		padding-right: var(--edge);
	}
</style>
