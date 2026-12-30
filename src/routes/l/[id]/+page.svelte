<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { amountLabel, label, step } from '#lib/amount.ts';
	import Icon from '#lib/Icon.svelte';
	import { countable, lists, progress, type List } from '#lib/lists.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	const list = $derived(lists.find(params.id));
	const count = $derived(list ? progress(list) : { done: 0, total: 0 });

	let editing = $state(false);
	let extra = $state('');
	let copied = $state(false);
	let hint = $state('');
	let addField = $state<HTMLInputElement>();

	const canRead = typeof navigator.clipboard?.readText === 'function';

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!list) return;
		hint = '';
		if (extra.trim()) {
			if (lists.add(list, extra)) extra = '';
			return;
		}
		if (!canRead) return;
		try {
			if (!lists.add(list, await navigator.clipboard.readText())) {
				hint = 'Det finns ingen text att klistra in. Kopiera listan först.';
			}
		} catch {
			hint = 'Webbläsaren gav inte tillgång till urklipp. Håll fingret i fältet och välj Klistra in.';
		}
	}

	// Inklistrat var som helst på sidan slås ihop med listan. I ett fält gäller det bara flera rader,
	// så att det går att klistra in ett enstaka ord.
	function onpaste(event: ClipboardEvent) {
		const text = event.clipboardData?.getData('text/plain') ?? '';
		const field = event.target instanceof HTMLInputElement && event.target.type !== 'checkbox';
		if (!list || (field && (event.target !== addField || extra.trim() || !text.trim().includes('\n')))) return;
		if (lists.add(list, text)) event.preventDefault();
	}

	function uncheckAll(list: List) {
		for (const item of list.items) item.done = false;
		lists.save();
	}

	async function share(list: List) {
		const left = list.items.filter((item) => !item.done);
		const text = [
			`${list.title}:`,
			...left.map((item) => (item.heading ? `${item.text}:` : `- ${label(item)}`))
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

<svelte:window {onpaste} />

<nav>
	<a class="quiet" href={resolve('/')}>← Alla listor</a>
	{#if list}
		<button class="quiet" onclick={() => (editing = !editing)}>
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
							class="icon delete"
							aria-label="Ta bort {item.text}"
							onclick={() => lists.removeItem(list, item)}
						>
							<Icon name="remove" />
						</button>
						<input
							class="edit"
							aria-label={item.heading ? 'Rubrik' : 'Sak på listan'}
							value={label(item)}
							onchange={(event) => lists.rename(list, item, event.currentTarget.value)}
						/>
					{:else if item.heading}
						<h2>{item.text}</h2>
					{:else}
						<label>
							<input type="checkbox" bind:checked={item.done} onchange={() => lists.save()} />
							<span class="text"><span class="strike">{item.text}</span></span>
						</label>
						<div class="amount">
							{#if countable(item) && step(item, -1)}
								<button
									class="icon"
									aria-label="Minska {item.text}"
									onclick={() => lists.step(list, item, -1)}
								>
									<Icon name="less" />
								</button>
							{:else}
								<button
									class="icon"
									aria-label="Ta bort {item.text}"
									onclick={() => lists.removeItem(list, item)}
								>
									<Icon name="remove" />
								</button>
							{/if}
							{#if item.amount !== undefined}<span class="number">{amountLabel(item)}</span>{/if}
							{#if countable(item)}
								<button
									class="icon"
									aria-label="Öka {item.text}"
									onclick={() => lists.step(list, item, 1)}
								>
									<Icon name="more" />
								</button>
							{/if}
						</div>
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
				bind:this={addField}
			/>
			{#if extra.trim()}
				<button class="quiet">Lägg till</button>
			{:else if canRead}
				<button class="quiet">Klistra in</button>
			{/if}
		</form>
	</div>

	<div class="toast" role="status">
		{#if lists.undo?.id === list.id}
			<p class="notice undo">
				<span>{lists.undo.message}</span>
				<button class="quiet" onclick={() => lists.undoChange()}>Ångra</button>
			</p>
		{:else if hint}
			<p class="notice">{hint}</p>
		{/if}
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
		padding: 0.75rem 0.25rem 0.75rem 1rem;
		hyphens: auto;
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
		width: var(--gutter);
	}

	.amount {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		flex: none;
		padding-right: calc(var(--edge) - 0.75rem);
	}

	.number {
		min-width: 1.5rem;
		text-align: center;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}

	/* Följer med längst ner, så att Ångra syns även i en lång lista. */
	.toast {
		position: sticky;
		bottom: calc(0.75rem + env(safe-area-inset-bottom));
		margin-top: 0.75rem;
	}

	.toast .notice {
		margin-bottom: 0;
		box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.18);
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
