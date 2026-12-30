<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { lists, progress, type List } from '#lib/lists.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	const list = $derived(lists.find(params.id));
	const count = $derived(list ? progress(list) : { done: 0, total: 0 });

	let editing = $state(false);
	let extra = $state('');
	let copied = $state(false);

	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		if (list && lists.add(list, extra)) extra = '';
	}

	// Ett enradsfält slår ihop raderna, så flera inklistrade rader tas om hand här.
	function onpaste(event: ClipboardEvent) {
		const text = event.clipboardData?.getData('text/plain') ?? '';
		if (extra.trim() || !text.trim().includes('\n') || !list) return;
		if (lists.add(list, text)) event.preventDefault();
	}

	function removeItem(list: List, id: string) {
		list.items = list.items.filter((item) => item.id !== id);
		lists.save();
	}

	function finishEditing(list: List) {
		list.items = list.items.filter((item) => item.text.trim());
		lists.save();
		editing = false;
	}

	function uncheckAll(list: List) {
		for (const item of list.items) item.done = false;
		lists.save();
	}

	async function share(list: List) {
		const left = list.items.filter((item) => !item.done);
		const text = [
			`${list.title}:`,
			...left.map((item) => (item.heading ? `${item.text}:` : `- ${item.text}`))
		].join('\n');
		try {
			if (navigator.share) {
				await navigator.share({ text });
			} else {
				await navigator.clipboard.writeText(text);
				copied = true;
				setTimeout(() => (copied = false), 2000);
			}
		} catch {
			// Delningen avbröts.
		}
	}

	function remove(list: List) {
		lists.remove(list);
		goto(resolve('/'), { replace: true });
	}
</script>

<svelte:head><title>{list?.title || 'Listan finns inte'} – Lizts</title></svelte:head>

<nav>
	<a class="quiet" href={resolve('/')}>← Alla listor</a>
	{#if list}
		<button class="quiet" onclick={() => (editing ? finishEditing(list) : (editing = true))}>
			{editing ? 'Klar' : 'Ändra'}
		</button>
	{/if}
</nav>

{#if list}
	<header>
		{#if editing}
			<input
				class="edit title"
				aria-label="Listans namn"
				bind:value={list.title}
				oninput={() => lists.save()}
			/>
		{:else}
			<h1 class="title">{list.title}</h1>
		{/if}
		<p role="status">
			{#if count.total && count.done === count.total}
				Allt är avbockat.
			{:else}
				{count.done} av {count.total} avbockade
			{/if}
		</p>
	</header>

	<div class="sheet">
		<ul>
			{#each list.items as item (item.id)}
				<li class={{ heading: item.heading }}>
					{#if editing}
						<button
							class="delete"
							aria-label="Ta bort {item.text}"
							onclick={() => removeItem(list, item.id)}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
						</button>
						<input
							class="edit"
							aria-label={item.heading ? 'Rubrik' : 'Sak på listan'}
							bind:value={item.text}
							oninput={() => lists.save()}
						/>
					{:else if item.heading}
						<h2>{item.text}</h2>
					{:else}
						<label>
							<input type="checkbox" bind:checked={item.done} onchange={() => lists.save()} />
							<span class="text"><span class="strike">{item.text}</span></span>
						</label>
					{/if}
				</li>
			{/each}
		</ul>

		<form {onsubmit}>
			<input
				aria-label="Lägg till på listan"
				placeholder="Lägg till"
				enterkeyhint="done"
				autocomplete="off"
				bind:value={extra}
				{onpaste}
			/>
			{#if extra.trim()}<button class="quiet">Lägg till</button>{/if}
		</form>
	</div>

	<footer>
		{#if editing}
			<button class="quiet" onclick={() => remove(list)}>Radera listan</button>
		{:else}
			<button class="quiet" onclick={() => share(list)}>
				{copied ? 'Kopierad' : 'Skicka det som är kvar'}
			</button>
			{#if count.done}
				<button class="quiet" onclick={() => uncheckAll(list)}>Avmarkera alla</button>
			{/if}
		{/if}
	</footer>

	<details>
		<summary>Visa texten du klistrade in</summary>
		<p>{list.source}</p>
	</details>
{:else}
	<header>
		<h1 class="title">Listan finns inte</h1>
		<p>Listor sparas bara i den webbläsare där de skapades.</p>
	</header>
{/if}

<style>
	nav {
		display: flex;
		justify-content: space-between;
		padding: 0 var(--edge);
	}

	header {
		padding: 0.5rem var(--edge) 1.25rem;
	}

	header p {
		color: var(--faded);
		font-variant-numeric: tabular-nums;
	}

	.title {
		font-size: 2rem;
		font-weight: 750;
		letter-spacing: -0.02em;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}

	/* Marginalen löper obruten genom hela listan. */
	.sheet {
		border-top: 1px solid var(--rule);
		background: linear-gradient(var(--margin), var(--margin)) var(--gutter) 0 / 1.5px 100% no-repeat;
	}

	li,
	form {
		display: flex;
		align-items: stretch;
		min-height: 3.5rem;
		border-bottom: 1px solid var(--rule);
	}

	label {
		display: grid;
		grid-template-columns: var(--gutter) 1fr;
		align-items: center;
		flex: 1;
		min-width: 0;
		cursor: pointer;
	}

	label:has(:focus-visible) {
		outline: 3px solid var(--pen);
		outline-offset: -3px;
	}

	input[type='checkbox'] {
		appearance: none;
		justify-self: center;
		width: 1.625rem;
		height: 1.625rem;
		margin: 0;
		border: 2px solid var(--faded);
		border-radius: 0.3rem;
		outline: 0;
		cursor: pointer;
	}

	input[type='checkbox']:checked {
		border-color: var(--pen);
		background: var(--pen);
	}

	input[type='checkbox']:checked::after {
		content: '';
		display: block;
		width: 0.45rem;
		height: 0.85rem;
		margin: 0.05rem auto 0;
		border: solid var(--on-pen);
		border-width: 0 3px 3px 0;
		rotate: 42deg;
	}

	.text {
		min-width: 0;
		padding: 0.75rem var(--edge) 0.75rem 1rem;
		overflow-wrap: anywhere;
	}

	/* Pennstrecket dras från vänster till höger, även över flera rader. */
	.strike {
		background: linear-gradient(var(--pen), var(--pen)) 0 58% / 0% 2px no-repeat;
		transition:
			background-size 0.25s ease-out,
			color 0.25s;
	}

	:checked + .text .strike {
		background-size: 100% 2px;
		color: var(--faded);
	}

	h2 {
		align-self: end;
		padding: 1.25rem var(--edge) 0.5rem calc(var(--gutter) + 1rem);
		font-size: 1.125rem;
		font-weight: 750;
		overflow-wrap: anywhere;
	}

	.edit,
	form input {
		flex: 1;
		width: 100%;
		min-width: 0;
		padding: 0 var(--edge) 0 1rem;
		border: 0;
		border-radius: 0;
		background: none;
	}

	.edit:focus-visible,
	form input:focus-visible {
		outline-offset: -3px;
	}

	.edit.title {
		padding: 0;
		border-bottom: 1.5px solid var(--rule);
	}

	.heading .edit {
		font-weight: 750;
	}

	.delete {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--gutter);
		border: 0;
		background: none;
		color: var(--faded);
		cursor: pointer;
	}

	.delete:focus-visible {
		outline-offset: -3px;
	}

	.delete svg {
		width: 1.5rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: round;
	}

	form {
		padding-left: var(--gutter);
	}

	form input::placeholder {
		color: var(--faded);
		opacity: 1;
	}

	form button {
		flex: none;
		padding-right: var(--edge);
		align-self: center;
	}

	footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 1.5rem;
		padding: 0.75rem var(--edge);
	}

	details {
		padding: 0 var(--edge);
		color: var(--faded);
		font-size: 1rem;
	}

	summary {
		padding: 0.625rem 0.25rem;
		cursor: pointer;
	}

	details p {
		padding: 0.25rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	@media (prefers-reduced-motion: reduce) {
		.strike {
			transition: none;
		}
	}
</style>
