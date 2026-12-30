<script lang="ts">
	const paths = {
		remove: 'M6 6l12 12M18 6L6 18',
		less: 'M5 12h14',
		more: 'M5 12h14M12 5v14'
	};

	let { name }: { name: keyof typeof paths } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
