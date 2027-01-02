<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from '#lib/Icon.svelte';
	import Settings from '#lib/Settings.svelte';
	import Notice from '#lib/Notice.svelte';
	import { backupFile, readBackup } from '#lib/backup.ts';
	import { canRead, pastedText, readClipboard } from '#lib/clipboard.ts';
	import { codeOf } from '#lib/code.ts';
	import { linkIn } from '#lib/link.ts';
	import { isUnsent, lists, progress, type List } from '#lib/lists.svelte.ts';
	import { openLink } from '#lib/open-link.ts';

	let text = $state('');
	let hint = $state('');
	let backupHint = $state('');

	function open(source: string) {
		if (openLink(source, (message) => (hint = message))) return true;
		const id = lists.create(source);
		if (!id) return false;
		lists.removed = undefined;
		goto(resolve('/l/[id]', { id }));
		return true;
	}

	function openEmpty() {
		const id = lists.createEmpty();
		lists.removed = undefined;
		goto(resolve('/l/[id]', { id }));
	}

	// Klistrar man in i en tom ruta, eller var som helst på sidan, blir det en lista direkt.
	function onpaste(event: ClipboardEvent) {
		if (text.trim()) return;
		if (open(pastedText(event))) event.preventDefault();
	}

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		hint = '';
		if (text.trim()) {
			if (!open(text)) hint = 'Hittade inget att göra en lista av.';
			return;
		}
		try {
			if (!open(await readClipboard())) {
				hint = 'Det finns ingen text att klistra in. Kopiera smset först.';
			}
		} catch {
			hint = 'Webbläsaren gav inte tillgång till urklipp. Håll fingret i rutan och välj Klistra in.';
		}
	}

	async function backup() {
		const file = backupFile($state.snapshot(lists.kept) as List[]);
		backupHint = '';
		// På mobil väljer man var filen ska sparas i delningsmenyn, på dator laddas den ner.
		if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
			try {
				await navigator.share({ files: [file] });
				return;
			} catch (error) {
				if ((error as Error).name === 'AbortError') return;
			}
		}
		const link = document.createElement('a');
		link.href = URL.createObjectURL(file);
		link.download = file.name;
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
		backupHint = `Sparad som ”${file.name}” bland dina hämtade filer.`;
	}

	async function restore(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		const found = readBackup(await file.text());
		// Annars händer inget om man väljer samma fil igen.
		input.value = '';
		if (!found?.length) {
			backupHint = 'Det där är ingen säkerhetskopia från Lizts.';
			return;
		}
		lists.restore(found);
		backupHint = found.length === 1 ? '1 lista är återställd.' : `${found.length} listor är återställda.`;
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
	{#if !text.trim()}
		<button type="button" class="quiet empty" onclick={openEmpty}>Börja med en tom lista</button>
	{/if}
	<p class="hint" role="status">{hint}</p>
</form>

<div role="status">
	{#if lists.removed}
		<Notice
			message="”{lists.removed.list.title}” är raderad."
			onundo={() => lists.undoRemove()}
			onclose={() => (lists.removed = undefined)}
		/>
	{/if}
</div>

{#if lists.kept.length}
	<section>
		<h2>Dina listor</h2>
		<ul>
			{#each lists.kept as list (list.id)}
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

<Settings>
	<div class="backup">
		{#if lists.kept.length}
			<button class="quiet" onclick={backup}>Säkerhetskopiera alla</button>
		{/if}
		<label class="quiet restore">
			<input type="file" accept=".txt,text/plain" onchange={restore} />
			Återställ från kopia
		</label>
	</div>
	<p role="status">{backupHint}</p>
</Settings>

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

	.empty {
		justify-content: center;
		width: 100%;
		margin-top: 0.5rem;
	}

	.hint {
		min-height: 1.4em;
		margin-top: 0.25rem;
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

	.backup {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 1rem;
	}

	.backup + p {
		padding: 0 0.25rem;
	}

	.restore {
		display: inline-flex;
		align-items: center;
		margin: 0;
		color: var(--pen);
		cursor: pointer;
	}

	.restore:focus-within {
		outline: 3px solid var(--pen);
		outline-offset: 2px;
	}

	.restore input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	.count {
		flex: none;
		color: var(--faded);
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
	}
</style>
