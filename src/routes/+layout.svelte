<script lang="ts">
	import '@fontsource-variable/bricolage-grotesque/wght.css';
	import '../app.css';
	import { updated } from '$app/state';
	import { lists } from '#lib/lists.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// En installerad app kan ligga öppen i dagar. Ladda om när man kommer tillbaka och det finns en
	// ny version, men inte mitt i något man håller på att skriva. Allt annat är redan sparat.
	async function onvisibilitychange() {
		if (document.visibilityState !== 'visible') return;
		const isNew = updated.current || (await updated.check().catch(() => false));
		const fields = [...document.querySelectorAll<HTMLInputElement>('textarea, input:not([type=checkbox])')];
		if (isNew && !fields.some((field) => field.value || field === document.activeElement)) {
			location.reload();
		}
	}
</script>

<svelte:document {onvisibilitychange} />

<main>
	{#if lists.failed}
		<p class="notice" role="alert">
			Webbläsaren kunde inte spara. Listan försvinner om du stänger sidan.
		</p>
	{/if}
	{@render children()}
</main>
