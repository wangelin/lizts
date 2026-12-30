<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from '#lib/Icon.svelte';
	import { codeOf } from '#lib/code.ts';
	import { linkIn } from '#lib/link.ts';
	import { isUnsent, lists, progress, type List } from '#lib/lists.svelte.ts';
	import { openLink } from '#lib/open-link.ts';

	let text = $state('');
	let hint = $state('');

	const canRead = typeof navigator.clipboard?.readText === 'function';

	function open(source: string) {
		if (openLink(source)) return true;
		const id = lists.create(source);
		if (!id) return false;
		lists.removed = undefined;
		goto(resolve('/l/[id]', { id }));
		return true;
	}

	// Klistrar man in i en tom ruta, eller var som helst på sidan, blir det en lista direkt.
	function onpaste(event: ClipboardEvent) {
		if (text.trim()) return;
		if (open(event.clipboardData?.getData('text/plain') ?? '')) event.preventDefault();
	}

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		hint = '';
		if (text.trim()) {
			if (!open(text)) hint = 'Hittade inget att göra en lista av.';
			return;
		}
		try {
			if (!open(await navigator.clipboard.readText())) {
				hint = 'Det finns ingen text att klistra in. Kopiera smset först.';
			}
		} catch {
			hint = 'Webbläsaren gav inte tillgång till urklipp. Håll fingret i rutan och välj Klistra in.';
		}
	}

	const dateOf = (list: List) =>
		new Date(list.created).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' });

	onMount(() => {
		// Text som delats till den installerade appen, se share_target i manifestet.
		const shared = new URLSearchParams(location.search);
		const source = ['title', 'text', 'url'].map((key) => shared.get(key)).filter(Boolean).join('\n');
		if (!location.search) return;
		const data = linkIn(source);
		const id = !data && source && lists.create(source);
		// Byt adress helt, annars skapas listan igen när sidan laddas om.
		location.replace(location.pathname + (data ? resolve('/d/[data]', { data }) : id ? resolve('/l/[id]', { id }) : ''));
	});
</script>

<svelte:head><title>Lizts</title></svelte:head>
<svelte:window {onpaste} />

<h1>Lizts</h1>

<form {onsubmit}>
	<label for="text">Klistra in ett sms, få en lista att bocka av.</label>
	<textarea
		id="text"
		rows="5"
		bind:value={text}
		placeholder={'Kan du köpa mjölk, ägg och bröd?\nGlöm inte att ringa banken'}
	></textarea>
	{#if text.trim() || !canRead}
		<button class="button" disabled={!text.trim()}>Gör en lista</button>
	{:else}
		<button class="button">Klistra in</button>
	{/if}
	<p class="hint" role="status">{hint}</p>
</form>

{#if lists.removed}
	<p class="notice undo" role="status">
		<span>”{lists.removed.list.title}” är raderad.</span>
		<button class="quiet" onclick={() => lists.undoRemove()}>Ångra</button>
	</p>
{/if}

{#if lists.all.length}
	<section>
		<h2>Dina listor</h2>
		<ul>
			{#each lists.all as list (list.id)}
				{const { done, total } = $derived(progress(list))}
				<li>
					<a href={resolve('/l/[id]', { id: list.id })}>
						<span class="title">
							{list.title}
							<small>
								{dateOf(list)}{#if list.sent !== undefined}, {codeOf(list.id)}{/if}{#if isUnsent(list)}, inte skickad{/if}
							</small>
						</span>
						<span class="count">
							{total === 0 ? 'Tom' : done === total ? 'Klar' : `${done} av ${total}`}
						</span>
					</a>
					<button class="icon" aria-label="Radera {list.title}" onclick={() => lists.remove(list)}>
						<Icon name="remove" />
					</button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	h1 {
		padding: 0 var(--edge);
		font-size: 2.75rem;
		font-weight: 800;
		letter-spacing: -0.03em;
		line-height: 1.1;
	}

	form {
		padding: 0.25rem var(--edge) 0;
	}

	label {
		display: block;
		margin-bottom: 1.25rem;
		color: var(--faded);
	}

	textarea {
		display: block;
		width: 100%;
		padding: 0.875rem 1rem;
		border: 1.5px solid var(--rule);
		border-radius: 0.5rem;
		background: var(--field);
		resize: vertical;
	}

	textarea::placeholder {
		color: var(--faded);
		opacity: 1;
	}

	.button {
		width: 100%;
		margin-top: 0.75rem;
	}

	.button:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.hint {
		min-height: 1.4em;
		margin-top: 0.75rem;
		font-size: 1rem;
	}

	section {
		margin-top: 1rem;
	}

	h2 {
		padding: 0 var(--edge) 0.5rem;
		font-size: 1rem;
		font-weight: 650;
	}

	li {
		display: flex;
		align-items: center;
		padding-right: calc(var(--edge) - 0.75rem);
		border-top: 1px solid var(--rule);
	}

	li:last-child {
		border-bottom: 1px solid var(--rule);
	}

	li a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex: 1;
		gap: 1rem;
		min-width: 0;
		min-height: 3.5rem;
		padding: 0.5rem 0.25rem 0.5rem var(--edge);
		color: inherit;
		text-decoration: none;
	}

	li a:hover .title {
		color: var(--pen);
	}

	li a:focus-visible {
		outline-offset: -3px;
	}

	.title {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	small {
		display: block;
		color: var(--faded);
		font-size: 0.9375rem;
	}

	.count {
		flex: none;
		color: var(--faded);
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
	}
</style>
