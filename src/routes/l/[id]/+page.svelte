<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import AddForm from '#lib/AddForm.svelte';
	import { amountLabel, isThing, label, step } from '#lib/amount.ts';
	import { emojiFor } from '#lib/emoji.ts';
	import Icon from '#lib/Icon.svelte';
	import { encode } from '#lib/link.ts';
	import { countsItems, lists, progress, type List } from '#lib/lists.svelte.ts';
	import { groupsOf, type Item } from '#lib/merge.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	const list = $derived(lists.find(params.id));
	const count = $derived(list ? progress(list) : { done: 0, total: 0 });
	const counts = $derived(!!list && countsItems(list));
	const groups = $derived(groupsOf(list?.items ?? []));

	let editing = $state(false);
	/** Gruppen som har ett öppet fält för att lägga till. */
	let addingTo = $state<string>();
	let newGroup = $state<string>();
	let copied = $state<'left' | 'all' | 'link'>();
	let hint = $state('');

	// Inklistrat var som helst på sidan slås ihop med listan. Textfälten sköter sig själva.
	function onpaste(event: ClipboardEvent) {
		const field = event.target instanceof HTMLInputElement && event.target.type !== 'checkbox';
		if (!list || field) return;
		if (lists.add(list, event.clipboardData?.getData('text/plain') ?? '')) event.preventDefault();
	}

	function addGroup(list: List) {
		editing = true;
		newGroup = lists.addGroup(list);
	}

	function openAdd(heading: Item) {
		if (heading.collapsed) lists.toggle(heading);
		addingTo = addingTo === heading.id ? undefined : heading.id;
	}

	/** Markerar namnet på en ny grupp, så att det bara är att skriva. */
	function selectIfNew(id: string) {
		return (input: HTMLInputElement) => {
			if (id !== newGroup) return;
			newGroup = undefined;
			input.focus();
			input.select();
		};
	}

	function asText(list: List, what: 'left' | 'all') {
		const lines = groupsOf(list.items).flatMap(({ heading, items }) => {
			const left = items
				.filter((item) => what === 'all' || !item.done)
				.map((item) => `${item.done ? '✓' : '-'} ${label(item)}`);
			return heading && left.length ? [`${heading.text}:`, ...left] : left;
		});
		return [`${list.title}:`, ...lines].join('\n');
	}

	async function share(list: List, what: 'left' | 'all' | 'link') {
		try {
			// Det efter # skickas aldrig till någon server, så listan syns bara för den som får länken.
			const data: ShareData =
				what === 'link'
					? { title: list.title, url: `${location.origin}${location.pathname}#/d/${await encode(list)}` }
					: { text: asText(list, what) };
			if (navigator.share) {
				await navigator.share(data);
			} else {
				await navigator.clipboard.writeText(data.url ?? data.text!);
				copied = what;
				setTimeout(() => (copied = undefined), 2000);
			}
		} catch {
			// Delningen avbröts.
		}
	}

	function removeList(list: List) {
		lists.remove(list);
		goto(resolve('/'), { replace: true });
	}
</script>

{#snippet remove(list: List, item: Item)}
	<button
		class="icon delete"
		aria-label="Ta bort {item.text}"
		onclick={() => lists.removeItem(list, item)}
	>
		<Icon name="remove" />
	</button>
{/snippet}

{#snippet editRow(list: List, item: Item, heading?: Item)}
	{@render remove(list, item)}
	<input
		class="edit"
		aria-label="Sak på listan"
		value={label(item)}
		onchange={(event) => lists.rename(list, item, event.currentTarget.value)}
	/>
	{#if groups.length > 1}
		<span class="icon move">
			<Icon name="move" />
			<select
				aria-label="Flytta {item.text} till grupp"
				value={heading?.id ?? ''}
				onchange={(event) => lists.move(list, item, event.currentTarget.value)}
			>
				<option value="">Ingen grupp</option>
				{#each groups.slice(1) as group (group.heading!.id)}
					<option value={group.heading!.id}>{group.heading!.text}</option>
				{/each}
			</select>
		</span>
	{/if}
{/snippet}

{#snippet send(list: List, what: 'left' | 'all' | 'link', name: string)}
	<button class="quiet" aria-label="Skicka {name}" onclick={() => share(list, what)}>
		{copied === what ? 'kopierat' : name}
	</button>
{/snippet}

{#snippet checkRow(list: List, item: Item)}
	{const emoji = $derived(emojiFor(item.text))}
	<label>
		<input type="checkbox" bind:checked={item.done} onchange={() => lists.save()} />
		<span class="text">
			<span class="strike">{item.text}</span>
			{#if emoji}<span class="emoji" aria-hidden="true">{emoji}</span>{/if}
		</span>
	</label>
	<div class="amount">
		{#if !counts && item.amount !== undefined}<span class="number">{amountLabel(item)}</span>{/if}
		{#if counts && step(item, -1)}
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
		{#if counts && item.amount !== undefined}<span class="number">{amountLabel(item)}</span>{/if}
		{#if counts && isThing(item)}
			<button
				class="icon"
				aria-label="Öka {item.text}"
				onclick={() => lists.step(list, item, 1)}
			>
				<Icon name="more" />
			</button>
		{/if}
	</div>
{/snippet}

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
		{#each groups as { heading, items } (heading?.id ?? '')}
			{const open = $derived(editing || !heading?.collapsed)}
			{#if heading}
				<div class="heading">
					{#if editing}
						{@render remove(list, heading)}
						<input
							class="edit"
							aria-label="Gruppens namn"
							value={heading.text}
							onchange={(event) => lists.rename(list, heading, event.currentTarget.value)}
							{@attach selectIfNew(heading.id)}
						/>
					{:else}
						{const { done, total } = $derived(progress({ items }))}
						<h2>
							<button class="fold" aria-expanded={open} onclick={() => lists.toggle(heading)}>
								<span class={['chevron', { open }]}><Icon name="open" /></span>
								<span class="name">{heading.text}</span>
								<span class="count">
									{total === 0 ? 'Tom' : done === total ? 'Klar' : `${done} av ${total}`}
								</span>
							</button>
						</h2>
						<button
							class="icon"
							aria-label="Lägg till i {heading.text}"
							aria-expanded={addingTo === heading.id}
							onclick={() => openAdd(heading)}
						>
							<Icon name="more" />
						</button>
					{/if}
				</div>
			{/if}
			{#if open}
				<ul>
					{#each items as item (item.id)}
						<li>
							{#if editing}
								{@render editRow(list, item, heading)}
							{:else}
								{@render checkRow(list, item)}
							{/if}
						</li>
					{/each}
				</ul>
				{#if !heading}
					<AddForm {list} bind:hint />
				{:else if !editing && addingTo === heading.id}
					<AddForm {list} group={heading} bind:hint />
				{/if}
			{/if}
		{/each}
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
		{#if !editing}
			<div class="share">
				<span>Skicka</span>
				{#if count.done && count.done < count.total}{@render send(list, 'left', 'det som är kvar')}{/if}
				{@render send(list, 'all', 'allt')}
				{@render send(list, 'link', 'som länk')}
			</div>
			{#if count.done < count.total}
				<button class="quiet" onclick={() => lists.setAll(list, true)}>Markera alla</button>
			{/if}
			{#if count.done}
				<button class="quiet" onclick={() => lists.setAll(list, false)}>Avmarkera alla</button>
			{/if}
		{/if}
		<button class="quiet" onclick={() => addGroup(list)}>Ny grupp</button>
		{#if editing}
			<button class="quiet" onclick={() => lists.toggleCounts(list)}>
				{counts ? 'Dölj plus och minus' : 'Visa plus och minus'}
			</button>
			<button class="quiet" onclick={() => removeList(list)}>Radera listan</button>
		{/if}
	</footer>

	{#if list.source}
		<details>
			<summary>Visa texten du klistrade in</summary>
			<p>{list.source}</p>
		</details>
	{/if}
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
	.heading {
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

	.emoji {
		margin-left: 0.2em;
		white-space: nowrap;
		transition: opacity 0.25s;
	}

	:checked + .text .emoji {
		opacity: 0.4;
	}

	:checked + .text .strike {
		background-size: 100% 2px;
		color: var(--faded);
	}

	.edit {
		flex: 1;
		width: 100%;
		min-width: 0;
		padding: 0 var(--edge) 0 1rem;
		border: 0;
		border-radius: 0;
		background: none;
	}

	.edit:focus-visible {
		outline-offset: -3px;
	}

	.edit.title {
		padding: 0;
		border-bottom: 1.5px solid var(--rule);
	}

	.heading {
		align-items: center;
		padding-right: calc(var(--edge) - 0.75rem);
		font-weight: 750;
	}

	h2 {
		flex: 1;
		min-width: 0;
		font: inherit;
	}

	.heading .edit {
		align-self: stretch;
		font-weight: inherit;
	}

	.fold {
		display: grid;
		grid-template-columns: var(--gutter) 1fr auto;
		align-items: center;
		width: 100%;
		min-height: 3.5rem;
		padding: 0;
		border: 0;
		background: none;
		text-align: left;
		cursor: pointer;
	}

	.fold:focus-visible {
		outline-offset: -3px;
	}

	.chevron {
		justify-self: center;
		width: 1.375rem;
		height: 1.375rem;
		color: var(--faded);
		rotate: -90deg;
		transition: rotate 0.15s ease-out;
	}

	.chevron.open {
		rotate: 0deg;
	}

	.chevron :global(svg) {
		display: block;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.name {
		min-width: 0;
		padding: 0.75rem 0.5rem 0.75rem 1rem;
		overflow-wrap: anywhere;
		hyphens: auto;
	}

	.count {
		color: var(--faded);
		font-size: 1rem;
		font-weight: 400;
		font-variant-numeric: tabular-nums;
	}

	/* Ikonen syns, men det är telefonens egen lista som öppnas. */
	.move {
		position: relative;
		align-self: center;
		margin-right: calc(var(--edge) - 0.75rem);
	}

	.move:focus-within {
		outline: 3px solid var(--pen);
		outline-offset: -3px;
	}

	.move select {
		position: absolute;
		inset: 0;
		width: 100%;
		opacity: 0;
		font: inherit;
		cursor: pointer;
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

	footer {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.25rem;
		padding: 0.75rem var(--edge);
	}

	.share {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		flex: 1 0 100%;
		gap: 0 0.75rem;
		font-size: 1rem;
	}

	.share span {
		padding-left: 0.25rem;
		color: var(--faded);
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
		.strike,
		.emoji,
		.chevron {
			transition: none;
		}
	}
</style>
