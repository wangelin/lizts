<script lang="ts">
	const paths = {
		remove: 'M6 6l12 12M18 6L6 18',
		less: 'M5 12h14',
		more: 'M5 12h14M12 5v14',
		open: 'M6 9l6 6 6-6',
		move: 'M8 4v16M8 4L4 8M8 4l4 4M16 20V4M16 20l-4-4M16 20l4-4'
	};

	let { name }: { name: keyof typeof paths } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
