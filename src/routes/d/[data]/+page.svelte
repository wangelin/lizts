<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { decode } from '#lib/link.ts';
	import { lists } from '#lib/lists.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	let broken = $state(false);

	$effect(() => {
		const { data } = params;
		decode(data).then((linked) => {
			if (!linked) broken = true;
			else goto(resolve('/l/[id]', { id: lists.receive(data, linked) }), { replace: true });
		});
	});
</script>

<svelte:head><title>Delad lista – Lizts</title></svelte:head>

{#if broken}
	<div>
		<h1>Länken går inte att läsa</h1>
		<p>Den kan ha blivit avklippt på vägen. Be om en ny, eller klistra in listan som text.</p>
		<a class="quiet" href={resolve('/')}>← Alla listor</a>
	</div>
{/if}

<style>
	div {
		padding: 0 var(--edge);
	}

	h1 {
		font-size: 2rem;
		font-weight: 750;
		letter-spacing: -0.02em;
		line-height: 1.15;
	}

	p {
		margin: 0.5rem 0 1rem;
	}
</style>
