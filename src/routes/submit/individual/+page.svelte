<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import SiteHeader from '#lib/components/layout/SiteHeader.svelte';
	import SiteFooter from '#lib/components/layout/SiteFooter.svelte';

	let { data, form } = $props();

	const failed = $derived(form && 'values' in form ? form : null);
	const v = $derived(failed?.values ?? data.previous?.values);
	const ticked = $derived(failed?.bonus ?? data.previous?.bonus ?? []);
	const pickedProjects = $derived(failed?.picked ?? data.pickedBefore);
	const done = $derived(
		data.submissions.some((s) => s.status !== 'changes') || (form && 'sent' in form)
	);
	const redo = $derived(!done && data.redo);
	const STATUS: Record<string, string> = {
		pending: 'waiting for review',
		approved: 'approved',
		changes: 'needs changes'
	};

	let sending = $state(false);
	let preview = $state('');
	function showPreview(file: File | undefined) {
		if (preview) URL.revokeObjectURL(preview);
		preview = file ? URL.createObjectURL(file) : '';
	}
	onDestroy(() => showPreview(undefined));
</script>

<svelte:head>
	<title>submit · bytebeat</title>
</svelte:head>

<SiteHeader>
	<a href="/editor" class="btn ghost">editor</a>
</SiteHeader>

{#snippet text(
	name: keyof NonNullable<typeof v>,
	label: string,
	autocomplete: HTMLInputAttributes['autocomplete'] = 'off',
	opts: { type?: string; optional?: boolean; value?: string } = {}
)}
	<label>
		<span>{label}</span>
		<input
			{name}
			type={opts.type ?? 'text'}
			required={!opts.optional}
			{autocomplete}
			value={v?.[name] ?? opts.value ?? ''}
		/>
	</label>
{/snippet}

{#snippet area(name: keyof NonNullable<typeof v>, label: string, hint = '', rows = 4)}
	<label>
		<span>{label}</span>
		{#if hint}<small>{hint}</small>{/if}
		<textarea {name} {rows} required maxlength="5000" value={v?.[name] ?? ''}></textarea>
	</label>
{/snippet}

<main class="wrap">
	<h1>submit your track</h1>

	{#if !data.verified}
		<p class="notice">
			you can't get prizes until you're verified on
			<a href="https://auth.hackclub.com" target="_blank" rel="noopener">hack club auth</a>. you can
			still submit, we'll check again before sending the reward.
		</p>
	{/if}

	{#if done}
		<p class="notice">
			you've submitted! we'll review it and get back to you. each person can submit once, so if you
			need to change something, ask us in the
			<a href="https://hackclub.enterprise.slack.com/archives/C0CPN3ETGS2" target="_blank" rel="noopener">#bytebeat-help</a> on slack.
		</p>
	{:else if data.projects.length === 0}
		<p>
			you haven't saved a track yet. make one in the <a href="/editor">editor</a>, save it, then
			come back here.
		</p>
	{:else}
		{#if redo}
			<p class="notice" role="status">
				a reviewer asked for changes to your project. check your slack dms to see what to fix. your
				last answers are filled in below, so change what you need and submit again.
			</p>
		{/if}
		<p class="notice warn" role="note">
			<b>you only get one try!</b> once you submit, you can't change it or submit again (unless a
			reviewer asks you for changes). check your
			song against the <a href="/requirements">requirements</a> first.
		</p>
		<p>
			if your project is approved, you'll get a dm from the bytebeat bot on slack, and your grant
			will be sent to <b>{data.email}</b> on
			<a href="https://hcb.hackclub.com" target="_blank" rel="noopener">hcb</a>.
		</p>
		{#if !data.open}
			<p class="notice">submissions aren't open yet. you can look, but you can't send it.</p>
		{/if}
		{#if failed}<p class="notice error" role="alert">{failed.error}</p>{/if}

		<form
			method="POST"
			enctype="multipart/form-data"
			onsubmit={(e) => {
				if (sending || !confirm("you only get one try. submit this now? you can't change it after.")) {
					e.preventDefault();
					return;
				}
				sending = true;
			}}
		>
			<h2>your project</h2>
			<label>
				<span>what project are you submitting?</span>
				<select name="projectId" required>
					{#each data.projects as p (p.id)}
						<option value={p.id} selected={v?.projectId === p.id}>{p.title} ({p.id})</option>
					{/each}
				</select>
			</label>
			{@render area('description', 'what is your project about?', 'describe how it fits the requirements! write at least 2-3 sentences.')}
			{@render area('features', 'your 2-3 unique features')}
			<label>
				<span>screenshot</span>
				<small
					>your project in the editor (image, under 5 MB){redo
						? '. leave it empty to keep your old one.'
						: ''}</small
				>
				<input
					name="screenshot"
					type="file"
					accept="image/*"
					required={!redo}
					onchange={(e) => showPreview(e.currentTarget.files?.[0])}
				/>
				{#if preview}<img class="preview" src={preview} alt="your screenshot" />{/if}
			</label>
			<fieldset>
				<legend>hackatime project(s) you made this in</legend>
				<small>
					record with <a href="https://lapse.hackclub.com" target="_blank" rel="noopener">lapse</a> and send
					your timelapses to this project. we count your public lapse time, not just coding time.
				</small>
				{#if data.hackatime === null}
					<p class="notice" role="alert">couldn't load your hackatime projects. reload the page to try again.</p>
				{:else if data.hackatime.length === 0}
					<p class="notice">you don't have any hackatime projects with time on them yet.</p>
				{:else}
					{#each data.hackatime as p (p.name)}
						<label class="check">
							<input type="checkbox" name="hackatimeProject" value={p.name} checked={pickedProjects.includes(p.name)} />
							{p.name} <span class="muted">({p.time} coding)</span>
						</label>
					{/each}
				{/if}
			</fieldset>
			<fieldset>
				<legend>bonuses you did (optional)</legend>
				{#each data.bonuses as b (b)}
					<label class="check">
						<input type="checkbox" name="bonus" value={b} checked={ticked.includes(b)} />
						{b}
					</label>
				{/each}
			</fieldset>

			<h2>about you</h2>
			<p class="muted">we need this to check that you're eligible and to send your reward.</p>
			{#if data.known.name || data.known.birthday || data.known.address}
				<dl class="known">
					{#if data.known.name}<dt>name</dt><dd>{data.known.name}</dd>{/if}
					{#if data.known.birthday}<dt>birthday</dt><dd>{data.known.birthday}</dd>{/if}
					{#if data.known.address}<dt>address</dt><dd>{data.known.address}</dd>{/if}
				</dl>
				<p class="muted">
					this comes from your
					<a href="https://auth.hackclub.com" target="_blank" rel="noopener">hack club auth</a> account.
					wrong? fix it there, then log out and back in.
				</p>
			{/if}
			{#if !data.known.name}
				<div class="row">
					{@render text('firstName', 'first name', 'given-name', { value: data.firstName })}
					{@render text('lastName', 'last name', 'family-name')}
				</div>
			{/if}
			<div class="row">
				{#if !data.known.birthday}{@render text('birthday', 'birthday', 'bday', { type: 'date' })}{/if}
			</div>
			{#if !data.known.address}
				{@render text('address1', 'address line 1', 'address-line1')}
				{@render text('address2', 'address line 2 (optional)', 'address-line2', { optional: true })}
				<div class="row">
					{@render text('city', 'city', 'address-level2')}
					{@render text('state', 'state / province', 'address-level1')}
				</div>
				<div class="row">
					{@render text('zip', 'zip / postal code', 'postal-code')}
					{@render text('country', 'country', 'country-name')}
				</div>
			{/if}

			<h2>finally, some feedback</h2>
			{@render area('heardFrom', 'how did you hear about bytebeat?', '', 2)}
			{@render area('doingWell', 'what are we doing well?', '', 2)}
			{@render area('improve', 'how can we improve?', '', 2)}

			<p class="muted">remember: you only get one try, so double check everything above.</p>
			<button class="btn" disabled={sending || !data.open}>{sending ? 'submitting...' : 'submit'}</button>
		</form>
	{/if}

	{#if data.submissions.length}
		<section>
			<h2>your submission</h2>
			<ul>
				{#each data.submissions as s (s.id)}
					<li>
						<a href="/editor/{s.projectId}">{s.title}</a>
						<span class="muted">{STATUS[s.status] ?? s.status}, {s.createdAt.toLocaleDateString()}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</main>

<SiteFooter />

<style>
	main {
		max-width: 760px;
		padding-top: 3rem;
	}
	h1 {
		font-size: clamp(1.6rem, 7vw, 3rem);
		color: var(--orange);
		margin-bottom: 1.5rem;
	}
	h2 {
		font-size: 1rem;
		margin-bottom: 1rem;
	}
	section {
		padding-top: 2.5rem;
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 1.2rem;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	label:has(:required) > span::after {
		content: ' *';
		color: var(--orange);
	}
	small {
		color: var(--muted);
	}
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 1.2rem;
	}
	form h2 {
		margin: 1.5rem 0 0;
	}
	form p {
		margin: 0;
	}
	.known {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.3rem 1.2rem;
		margin: 0;
	}
	.known dt {
		color: var(--muted);
	}
	.known dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	fieldset {
		margin: 0;
		padding: 1rem;
		border: 2px solid var(--line);
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.check {
		flex-direction: row;
		align-items: center;
		gap: 0.6rem;
	}
	.preview {
		max-width: 240px;
		border: 2px solid var(--line);
	}
	.btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
	input,
	select,
	textarea {
		width: 100%;
		font: inherit;
		color: inherit;
		background: var(--navy-2);
		border: 2px solid var(--line);
		padding: 0.6rem 0.8rem;
	}
	input:focus,
	select:focus,
	textarea:focus {
		outline: none;
		border-color: var(--orange);
	}
	.check input {
		accent-color: var(--orange);
		width: auto;
	}
	button {
		align-self: flex-start;
	}
	.notice.warn {
		border-left-color: var(--orange);
		border: 2px solid var(--orange);
	}
	.notice {
		padding: 0.6rem 0.9rem;
		border-left: 2px solid var(--orange);
		background: var(--navy-2);
	}
	.error {
		color: var(--orange);
		margin: 0;
	}
	.muted {
		color: var(--muted);
		font-size: 0.9rem;
	}
</style>
