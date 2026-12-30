<script lang="ts">
	import { tick } from 'svelte';
	import { label } from './amount';
	import { blockOf, dropTargets, pathOf } from './groups';
	import Icon from './Icon.svelte';
	import { lists, type List } from './lists.svelte.ts';
	import type { Item } from './merge';

	let {
		list,
		selected = $bindable(),
		newGroup = $bindable()
	}: {
		list: List;
		/** Id på de valda raderna. */
		selected: string[];
		/** En nyss skapad grupp, vars namn ska markeras. */
		newGroup?: string;
	} = $props();

	type Drag = { ids: string[]; item: Item; name: string; startY: number; y: number };
	/** `before` är raden som det släpps ovanför, eller undefined för sist. */
	type Spot = { before?: string; top: number };

	let rows = $state<HTMLUListElement>();
	let drag = $state<Drag>();
	let spot = $state<Spot>();

	const headings = $derived(list.items.filter((item) => item.heading));
	/** Raderna som hör till en undergrupp och därför dras in. */
	const nested = $derived(
		new Set(list.items.filter((item) => pathOf(list.items, item.id).length > 1).map((item) => item.id))
	);
	const nameOf = (heading: Item) =>
		pathOf(list.items, heading.id)
			.map((part) => part.text)
			.join(' > ');

	/** Det som följer med: hela gruppen, alla valda, eller bara raden själv. */
	function idsFor(item: Item) {
		if (selected.includes(item.id)) return [...selected];
		return blockOf(list.items, item.id).map((row) => row.id);
	}

	function findSpot({ item: moving, y }: Drag): Spot {
		const top = rows!.getBoundingClientRect().top;
		const boxes = list.items.map((item, i) => ({ item, box: rows!.children[i].getBoundingClientRect() }));
		const end = { top: boxes.at(-1)!.box.bottom - top };
		if (!moving.heading) {
			const next = boxes.find(({ box }) => y < box.top + box.height / 2);
			return next ? { before: next.item.id, top: next.box.top - top } : end;
		}
		// En grupp kan bara hamna mellan andra grupper, inte mitt i en.
		const targets = dropTargets(list.items, moving);
		return boxes
			.filter(({ item }) => targets.includes(item.id))
			.map(({ item, box }): Spot => ({ before: item.id, top: box.top - top }))
			.concat(end)
			.reduce((best, other) =>
				Math.abs(other.top + top - y) < Math.abs(best.top + top - y) ? other : best
			);
	}

	function onpointerdown(event: PointerEvent, item: Item) {
		if (event.button !== 0 || drag) return;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		const ids = idsFor(item);
		const others = ids.length - 1;
		drag = {
			ids,
			item,
			name: others && !item.heading ? `${item.text} och ${others} till` : item.text,
			startY: event.clientY,
			y: event.clientY
		};
		requestAnimationFrame(follow);
	}

	// Körs varje bildruta, så att listan rullar även när fingret hålls stilla vid kanten.
	function follow() {
		if (!drag) return;
		if (spot || Math.abs(drag.y - drag.startY) > 5) {
			const edge = 90;
			const above = edge - drag.y;
			const below = drag.y - (window.innerHeight - edge);
			if (above > 0) window.scrollBy(0, -above / 6);
			else if (below > 0) window.scrollBy(0, below / 6);
			spot = findSpot(drag);
		}
		requestAnimationFrame(follow);
	}

	function drop() {
		if (drag && spot && lists.move(list, drag.ids, spot.before)) selected = [];
		cancel();
	}

	function cancel() {
		drag = undefined;
		spot = undefined;
	}

	async function onkeydown(event: KeyboardEvent, item: Item) {
		if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
		event.preventDefault();
		const handle = event.currentTarget as HTMLElement;
		lists.nudge(list, idsFor(item), event.key === 'ArrowUp' ? -1 : 1);
		await tick();
		handle.focus();
		handle.scrollIntoView({ block: 'nearest' });
	}

	function moveSelected(event: Event & { currentTarget: HTMLSelectElement }) {
		const target = event.currentTarget.value;
		if (target === 'new') newGroup = lists.moveToNewGroup(list, selected);
		else lists.moveToGroup(list, selected, target.slice(1));
		selected = [];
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
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && cancel()} />

<div class="sheet">
	<ul bind:this={rows}>
		{#each list.items as item (item.id)}
			<li
				class={{
					row: true,
					heading: item.heading && !item.level,
					sub: nested.has(item.id),
					subheading: item.level,
					done: item.done,
					selected: selected.includes(item.id),
					moving: spot && drag?.ids.includes(item.id)
				}}
			>
				{#if item.heading}
					<button
						class="icon gutter"
						aria-label="Ta bort gruppen {item.text}"
						onclick={() => lists.removeItem(list, item)}
					>
						<Icon name="remove" />
					</button>
				{:else}
					<label class="gutter">
						<input
							type="checkbox"
							aria-label="Välj {item.text}"
							value={item.id}
							bind:group={selected}
						/>
					</label>
				{/if}
				<input
					class="edit"
					aria-label={item.heading ? 'Gruppens namn' : 'Sak på listan'}
					value={label(item)}
					onchange={(event) => lists.rename(list, item, event.currentTarget.value)}
					{@attach selectIfNew(item.id)}
				/>
				{#if item.level || (item.heading && item !== headings[0])}
					<button
						class="icon"
						aria-label={item.level
							? `Gör ${item.text} till en egen grupp`
							: `Lägg ${item.text} under gruppen ovanför`}
						onclick={() => lists.toggleLevel(list, item)}
					>
						<Icon name={item.level ? 'unnest' : 'nest'} />
					</button>
				{/if}
				<button
					class="icon handle"
					aria-label="Flytta {item.text}, dra eller använd piltangenterna"
					onpointerdown={(event) => onpointerdown(event, item)}
					onpointermove={(event) => drag && (drag.y = event.clientY)}
					onpointerup={drop}
					onpointercancel={cancel}
					onkeydown={(event) => onkeydown(event, item)}
				>
					<Icon name="handle" />
				</button>
			</li>
		{/each}
	</ul>
	{#if spot}<div class="spot" style:top="{spot.top}px"></div>{/if}
</div>

{#if drag && spot}
	<div class="floating" style:top="{drag.y}px" aria-hidden="true">{drag.name}</div>
{/if}

{#if selected.length}
	<div class="toast">
		<div class="notice bar">
			<span role="status">{selected.length} {selected.length === 1 ? 'vald' : 'valda'}</span>
			<select aria-label="Flytta valda till" onchange={moveSelected}>
				<option value="" selected disabled>Flytta till</option>
				{#if headings.length}<option value="#">Utan grupp</option>{/if}
				{#each headings as heading (heading.id)}
					<option value="#{heading.id}">{nameOf(heading)}</option>
				{/each}
				<option value="new">Ny grupp</option>
			</select>
			<button
				class="quiet"
				onclick={() => {
					lists.removeItems(list, selected);
					selected = [];
				}}>Ta bort</button
			>
			<button class="icon" aria-label="Välj inget" onclick={() => (selected = [])}>
				<Icon name="remove" />
			</button>
		</div>
	</div>
{/if}

<style>
	.sheet {
		position: relative;
	}

	.selected {
		background: color-mix(in srgb, var(--pen) 12%, transparent);
	}

	.moving {
		opacity: 0.35;
	}

	.done .edit {
		color: var(--faded);
	}

	.heading {
		font-size: 1.25rem;
		font-weight: 750;
	}

	.subheading {
		font-weight: 650;
	}

	.gutter {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--gutter);
		cursor: pointer;
	}

	/* Rund, för att inte förväxlas med rutan som bockar av. */
	input[type='checkbox'] {
		appearance: none;
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		margin: 0;
		border: 2px solid var(--faded);
		border-radius: 50%;
		cursor: pointer;
	}

	input[type='checkbox']:checked {
		border-color: var(--pen);
	}

	input[type='checkbox']:checked::after {
		content: '';
		width: 0.875rem;
		height: 0.875rem;
		border-radius: 50%;
		background: var(--pen);
	}

	.edit {
		padding-right: 0.25rem;
		font-weight: inherit;
	}

	.handle {
		height: auto;
		width: 3.25rem;
		margin-right: calc(var(--edge) - 1rem);
		cursor: grab;
		/* Annars rullar sidan i stället för att raden följer med. */
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}

	.handle:active {
		cursor: grabbing;
	}

	.spot {
		position: absolute;
		inset-inline: 0;
		height: 4px;
		translate: 0 -50%;
		background: var(--pen);
		pointer-events: none;
	}

	.floating {
		position: fixed;
		left: max(var(--gutter), calc(50% - 18rem + var(--gutter)));
		z-index: 1;
		max-width: 14rem;
		padding: 0.5rem 1rem;
		overflow: hidden;
		translate: 0 -50%;
		border-radius: 0.5rem;
		background: var(--pen);
		color: var(--on-pen);
		font-weight: 650;
		text-overflow: ellipsis;
		white-space: nowrap;
		pointer-events: none;
	}

	.bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.25rem 0.25rem 0.25rem 0.75rem;
	}

	.bar span {
		flex: 1;
	}

	.bar span,
	.bar .quiet {
		white-space: nowrap;
	}

	select {
		min-width: 0;
		max-width: 9rem;
		min-height: 2.5rem;
		padding: 0 0.5rem;
		border: 1.5px solid var(--rule);
		border-radius: 0.5rem;
		background: var(--paper);
		color: var(--pen);
		font: inherit;
		font-weight: 550;
	}
</style>
