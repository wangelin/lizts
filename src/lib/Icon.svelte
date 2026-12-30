<script lang="ts">
	const paths = {
		remove: 'M6 6l12 12M18 6L6 18',
		less: 'M5 12h14',
		more: 'M5 12h14M12 5v14',
		open: 'M6 9l6 6 6-6',
		handle: 'M5 9h14M5 15h14',
		nest: 'M6 5v7h12M14 8l4 4-4 4',
		unnest: 'M18 12H6M10 8l-4 4 4 4'
	};

	let { name }: { name: keyof typeof paths } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
