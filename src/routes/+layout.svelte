<script lang="ts">
	import '@fontsource-variable/bricolage-grotesque/wght.css';
	import '../app.css';
	import { lists } from '#lib/lists.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<main>
	{#if lists.failed}
		<p class="notice" role="alert">
			Webbläsaren kunde inte spara. Listan försvinner om du stänger sidan.
		</p>
	{/if}
	{@render children()}
</main>
