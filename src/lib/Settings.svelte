<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<!-- Sådant som sällan behövs, så att det inte är i vägen. -->
<details>
	<summary>Inställningar</summary>
	{@render children()}
</details>

<style>
	details {
		/* Texten i knapparna ska börja där listorna börjar. */
		padding: 0.5rem calc(var(--edge) - 0.25rem);
		color: var(--faded);
		font-size: 1rem;
	}

	summary {
		width: fit-content;
		padding: 0.625rem 0.25rem;
		cursor: pointer;
	}
</style>
