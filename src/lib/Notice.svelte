<script lang="ts">
	import Icon from './Icon.svelte';

	let {
		message,
		onundo,
		onclose,
		seconds
	}: {
		message: string;
		onundo?: () => void;
		onclose: () => void;
		/** Efter så lång tid försvinner rutan av sig själv. Utelämnas den ligger rutan kvar. */
		seconds?: number;
	} = $props();

	$effect(() => {
		if (!seconds) return;
		const timer = setTimeout(() => onclose(), seconds * 1000);
		return () => clearTimeout(timer);
	});
</script>

<div class="notice">
	<span>{message}</span>
	{#if onundo}<button class="quiet" onclick={onundo}>Ångra</button>{/if}
	<button class="icon" aria-label="Stäng meddelandet" onclick={onclose}><Icon name="remove" /></button>
</div>

<style>
	.notice {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.25rem 0.25rem 0.25rem 1rem;
	}

	span {
		flex: 1;
		min-width: 0;
		padding: 0.5rem 0;
		overflow-wrap: anywhere;
	}
</style>
