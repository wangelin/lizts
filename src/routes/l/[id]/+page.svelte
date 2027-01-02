<script lang="ts">
	import { untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { slide } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Settings from '#lib/Settings.svelte';
	import AddForm from '#lib/AddForm.svelte';
	import { amountLabel, isThing, label, step } from '#lib/amount.ts';
	import EditSheet from '#lib/EditSheet.svelte';
	import { emojiFor } from '#lib/emoji.ts';
	import { allItems, groupsOf, type Group } from '#lib/groups.ts';
	import Icon from '#lib/Icon.svelte';
	import { pastedText } from '#lib/clipboard.ts';
	import { codeOf } from '#lib/code.ts';
	import { encode } from '#lib/link.ts';
	import { countsItems, defaultTitle, isUnsent, lists, progress, type List } from '#lib/lists.svelte.ts';
	import type { Item } from '#lib/merge.ts';
	import Notice from '#lib/Notice.svelte';
	import { openLink } from '#lib/open-link.ts';
	import { canSort } from '#lib/sort.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();

	const list = $derived(lists.find(params.id));
	/** En ny lista som inget hänt med, och som därför inte är sparad. */
	const draft = $derived(!!list && lists.isDraft(list));
	const count = $derived(list ? progress(list) : { done: 0, total: 0 });
	const counts = $derived(!!list && countsItems(list));
	const sortable = $derived(!!list && canSort(list.items));
	const groups = $derived(groupsOf(list?.items ?? []));

	let editing = $state(false);
	let titleField = $state<HTMLInputElement>();
	let sheet = $state<HTMLElement>();
	/** Gruppen som har ett öppet fält för att lägga till. */
	let addingTo = $state<string>();
	let newGroup = $state<string>();
	let selected = $state<string[]>([]);
	let copied = $state<'left' | 'all' | 'link'>();
	let hint = $state('');
	/** Saker som nyss bockats av eller tillbaka. De ligger kvar en stund innan de döljs eller flyttas. */
	let lingering = $state<string[]>([]);
	/** Klara grupper som fällts ut igen för hand. */
	let opened = $state<string[]>([]);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const isShown = (item: Item) => !lists.hideDone || !item.done || lingering.includes(item.id);
	/** En grupp döljs när allt i den är avbockat, men inte om den är tom eller håller på att fyllas på. */
	const isGroupShown = (group: Group) => {
		const items = allItems(group);
		return !group.heading || !items.length || items.some(isShown) || group.heading.id === addingTo;
	};

	const isLast = (item: Item) => item.done !== lingering.includes(item.id);
	const isGroupLast = (group: Group) => {
		const items = allItems(group);
		return !!group.heading && items.length > 0 && items.every(isLast);
	};

	const isGroupDone = (group: Group) => {
		const items = allItems(group);
		return items.length > 0 && items.every((item) => item.done && !lingering.includes(item.id));
	};
	const isAddingTo = ({ heading, subgroups }: Group): boolean =>
		(!!heading && heading.id === addingTo) || subgroups.some(isAddingTo);
	/** Klara grupper fälls ihop utan att det sparas, så de öppnas av sig själva när något behövs igen. */
	const isFolded = (group: Group) =>
		!!group.heading &&
		(!!group.heading.collapsed ||
			(lists.foldDone &&
				isGroupDone(group) &&
				!opened.includes(group.heading.id) &&
				!isAddingTo(group)));

	function toggleFold(group: Group) {
		const heading = group.heading!;
		const folded = isFolded(group);
		const folds = lists.foldDone && isGroupDone(group);
		opened = opened.filter((id) => id !== heading.id);
		if (folded && folds) opened.push(heading.id);
		if (!folded && isAddingTo(group)) addingTo = undefined;
		if (heading.collapsed || !folds) lists.toggle(heading);
	}

	/** Bara det som visas ändras, inte listan, så det som bockas tillbaka hamnar där det låg. */
	function arrange<T>(all: T[], shown: (one: T) => boolean, last: (one: T) => boolean) {
		const visible = all.filter(shown);
		if (!lists.doneLast) return visible;
		return [...visible.filter((one) => !last(one)), ...visible.filter(last)];
	}

	const moving = (duration: number) => ({ duration: prefersReducedMotion.current ? 0 : duration });

	function check(item: Item) {
		lists.save();
		if (!lists.hideDone && !lists.doneLast && !lists.foldDone) return;
		// Bockar man av flera i rad flyttas de tillsammans, så att raderna inte rör sig under fingret.
		lingering = lingering.includes(item.id)
			? lingering.filter((id) => id !== item.id)
			: [...lingering, item.id];
		clearTimeout(timer);
		timer = setTimeout(() => {
			lingering = [];
			// Behövs något i gruppen igen ska den fällas ihop nästa gång den blir klar.
			const done = groups.flatMap((group) => [group, ...group.subgroups]).filter(isGroupDone);
			opened = opened.filter((id) => done.some((group) => group.heading?.id === id));
		}, 1200);
	}

	// Inklistrat var som helst på sidan slås ihop med listan. Textfälten sköter sig själva.
	function onpaste(event: ClipboardEvent) {
		if (!list) return;
		const pasted = pastedText(event);
		// I en ny lista är namnet markerat, men flera rader är det som ska stå på listan.
		const isContent = event.target === titleField && !list.items.length && /\n|#\/d\//.test(pasted.trim());
		const field = event.target instanceof HTMLInputElement && event.target.type !== 'checkbox';
		if (field && !isContent) return;
		if (openLink(pasted, (message) => (hint = message)) || lists.add(list, pasted)) event.preventDefault();
	}

	/** I en ny tom lista går det att skriva namnet direkt, eller strunta i det. */
	function nameFirst(input: HTMLInputElement) {
		if (untrack(() => params.id) !== lists.fresh) return;
		lists.fresh = undefined;
		input.focus();
		input.select();
	}

	function onTitleKey(event: KeyboardEvent) {
		if (event.key !== 'Enter' || event.isComposing) return;
		if (editing) titleField?.blur();
		else sheet?.querySelector('input')?.focus();
	}

	function keepTitle(list: List) {
		if (list.title.trim()) return;
		list.title = defaultTitle(list.created);
		lists.save();
	}

	function toggleEditing() {
		editing = !editing;
		selected = [];
	}

	function addGroup(list: List) {
		editing = true;
		newGroup = lists.addGroup(list);
	}

	function openAdd(heading: Item) {
		if (heading.collapsed) lists.toggle(heading);
		addingTo = addingTo === heading.id ? undefined : heading.id;
	}

	function asText(list: List, what: 'left' | 'all') {
		const lines = ({ heading, items, subgroups }: Group, parent = ''): string[] => {
			// Undergrupper skrivs "Frukt > Citrus:", som också förstås när texten klistras in.
			const name = [parent, heading?.text].filter(Boolean).join(' > ');
			const left = items
				.filter((item) => what === 'all' || !item.done)
				.map((item) => `${item.done ? '✓' : '-'} ${label(item)}`);
			return [
				...(heading && left.length ? [`${name}:`] : []),
				...left,
				...subgroups.flatMap((group) => lines(group, name))
			];
		};
		return [`${list.title}:`, ...groupsOf(list.items).flatMap((group) => lines(group))].join('\n');
	}

	async function share(list: List, what: 'left' | 'all' | 'link') {
		try {
			// Det efter # skickas aldrig till någon server, så listan syns bara för den som får länken.
			const linked = what === 'link' ? lists.forLink(list) : undefined;
			const data: ShareData = linked
				? {
						// Bara länken skickas. Med text bredvid är det lätt att kopiera texten och missa länken.
						title: `${list.title} (${codeOf(list.id)})`,
						url: `${location.origin}${location.pathname}#/d/${await encode(linked)}`
					}
				: { text: asText(list, what === 'left' ? 'left' : 'all') };
			if (navigator.share) {
				await navigator.share(data);
			} else {
				await navigator.clipboard.writeText(data.url ?? data.text!);
				copied = what;
				setTimeout(() => (copied = undefined), 2000);
			}
			if (linked) lists.markSent(list, linked);
		} catch {
			// Delningen avbröts.
		}
	}

	function removeList(list: List) {
		lists.remove(list);
		goto(resolve('/'), { replace: true });
	}
</script>

{#snippet send(list: List, what: 'left' | 'all' | 'link', name: string)}
	<button class="quiet" aria-label="Skicka {name}" onclick={() => share(list, what)}>
		{copied === what ? 'kopierat' : name}
	</button>
{/snippet}

{#snippet setting(name: string, on: boolean, toggle: () => void)}
	<label class="setting">
		<input type="checkbox" checked={on} onchange={toggle} />
		{name}
	</label>
{/snippet}

{#snippet section(list: List, group: Group)}
	{const { heading, items, subgroups } = $derived(group)}
	{const folded = $derived(isFolded(group))}
	{#if heading}
		{const { done, total } = $derived(progress({ items: allItems(group) }))}
		<div class={['row heading', { sub: heading.level }]}>
			<h2>
				<button class="fold" aria-expanded={!folded} onclick={() => toggleFold(group)}>
					<span class={['chevron', { open: !folded }]}><Icon name="open" /></span>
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
		</div>
	{/if}
	{#if !folded}
		<div out:slide={moving(180)}>
			<ul class={{ sub: heading?.level }}>
				{#each arrange(items, isShown, isLast) as item (item.id)}
					<li class="row" animate:flip={moving(200)} out:slide={moving(lists.hideDone ? 180 : 0)}>
						{@render checkRow(list, item)}
					</li>
				{/each}
			</ul>
			{#if !heading}
				<AddForm {list} bind:hint />
			{:else if addingTo === heading.id}
				<AddForm {list} group={heading} bind:hint />
			{/if}
			{#each arrange(subgroups, isGroupShown, isGroupLast) as subgroup (subgroup.heading!.id)}
				{@render section(list, subgroup)}
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet checkRow(list: List, item: Item)}
	{const emoji = $derived(emojiFor(item.text))}
	<label>
		<input type="checkbox" bind:checked={item.done} onchange={() => check(item)} />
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
	<a class="quiet" href={resolve('/')}>{draft ? 'Avbryt' : '← Alla listor'}</a>
	{#if list && (editing || !draft)}
		<button class="quiet" onclick={toggleEditing}>
			{editing ? 'Klar' : 'Ändra'}
		</button>
	{/if}
</nav>

{#if list}
	<header>
		{#if editing || !list.items.length}
			<input
				class="edit title"
				aria-label="Listans namn"
				placeholder="Listans namn"
				enterkeyhint={editing ? 'done' : 'next'}
				autocomplete="off"
				bind:this={titleField}
				bind:value={list.title}
				oninput={() => lists.save()}
				onchange={() => keepTitle(list)}
				onkeydown={onTitleKey}
				{@attach nameFirst}
			/>
		{:else}
			<h1 class="title">{list.title}</h1>
		{/if}
		<div class="status">
			<p role="status">
				{#if draft}
					Listan sparas när du börjar skriva.
				{:else if !count.total}
					Listan är tom.
				{:else if count.done === count.total}
					Allt är avbockat.
				{:else}
					{count.done} av {count.total} avbockade
				{/if}
			</p>
			{#if !editing && sortable}
				<button class="quiet" onclick={() => lists.sort(list)}>
					<span aria-hidden="true">✨&nbsp;</span>Magisk sortering
				</button>
			{/if}
		</div>
		{#if list.sent !== undefined}
			<div class="shared">
				<span>{codeOf(list.id)}</span>
				{#if !editing && isUnsent(list)}
					<button class="quiet" onclick={() => share(list, 'link')}>Skicka ändringarna</button>
				{/if}
			</div>
		{/if}
	</header>

	{#if editing}
		<EditSheet {list} bind:selected bind:newGroup />
	{:else}
		<div class="sheet" bind:this={sheet}>
			{#each arrange(groups, isGroupShown, isGroupLast) as group (group.heading?.id ?? '')}
				{@render section(list, group)}
			{/each}
		</div>
	{/if}

	<div class="toast" role="status">
		{#if selected.length}
			<!-- Raden för de valda ligger på samma plats. -->
		{:else if lists.undo?.id === list.id}
			<!-- Ett nytt meddelande får hela sin tid, även om det förra fortfarande syns. -->
			{#key lists.undo}
				<Notice
					message={lists.undo.message}
					onundo={lists.undo.items && (() => lists.undoChange())}
					onclose={() => (lists.undo = undefined)}
					seconds={lists.undo.stays ? undefined : 10}
				/>
			{/key}
		{:else if hint}
			<Notice message={hint} onclose={() => (hint = '')} />
		{/if}
	</div>

	<footer>
		{#if !editing}
			{#if !draft}
				<div class="share">
					<span>Skicka</span>
					{#if count.done && count.done < count.total}{@render send(list, 'left', 'det som är kvar')}{/if}
					{#if count.total}{@render send(list, 'all', 'allt')}{/if}
					{@render send(list, 'link', 'som länk')}
				</div>
			{/if}
			{#if count.done < count.total}
				<button class="quiet" onclick={() => lists.setAll(list, true)}>Markera alla</button>
			{/if}
			{#if count.done}
				<button class="quiet" onclick={() => lists.setAll(list, false)}>Avmarkera alla</button>
			{/if}
		{/if}
		<button class="quiet" onclick={() => addGroup(list)}>Ny grupp</button>
		{#if editing}
			<button class="quiet" onclick={() => removeList(list)}>Radera listan</button>
		{/if}
	</footer>

	<Settings>
		{@render setting('Dölj avbockade', lists.hideDone, () => lists.toggleSetting('hideDone'))}
		{@render setting('Avbockat längst ned', lists.doneLast, () => lists.toggleSetting('doneLast'))}
		{@render setting('Fäll ihop klara grupper', lists.foldDone, () => lists.toggleSetting('foldDone'))}
		{@render setting('Visa plus och minus', counts, () => lists.toggleCounts(list))}
		{#if list.source}
			<h2 class="source">Texten du klistrade in</h2>
			<p class="source">{list.source}</p>
		{/if}
	</Settings>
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

	.status {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		column-gap: 1rem;
		min-height: 2.75rem;
	}

	.shared {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		min-height: 2.75rem;
		color: var(--faded);
		font-size: 1rem;
	}

	.shared .quiet {
		margin-left: -0.25rem;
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

	label {
		display: grid;
		grid-template-columns: var(--gutter) 1fr;
		align-items: center;
		flex: 1;
		min-width: 0;
		cursor: pointer;
	}

	.setting {
		grid-template-columns: auto 1fr;
		gap: 0.75rem;
		width: fit-content;
		min-height: 2.75rem;
		padding: 0 0.25rem;
		color: var(--ink);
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
		padding: 0.75rem 0.25rem 0.75rem calc(1rem + var(--indent, 0rem));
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

	.edit.title {
		padding: 0;
		border-bottom: 1.5px solid var(--rule);
	}

	.heading {
		align-items: center;
		padding-right: calc(var(--edge) - 0.75rem);
		font-size: 1.25rem;
		font-weight: 750;
	}

	.heading.sub {
		font-size: inherit;
		font-weight: 650;
	}

	h2 {
		flex: 1;
		min-width: 0;
		font: inherit;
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
		padding: 0.75rem 0.5rem 0.75rem calc(1rem + var(--indent, 0rem));
		overflow-wrap: anywhere;
		hyphens: auto;
	}

	.count {
		color: var(--faded);
		font-size: 1rem;
		font-weight: 400;
		font-variant-numeric: tabular-nums;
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

	.source {
		padding: 0.25rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	h2.source {
		padding-top: 0.75rem;
		font-weight: 550;
	}

	@media (prefers-reduced-motion: reduce) {
		.strike,
		.emoji,
		.chevron {
			transition: none;
		}
	}
</style>
