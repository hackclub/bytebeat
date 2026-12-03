<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import SiteHeader from '#lib/components/layout/SiteHeader.svelte';
	import SiteFooter from '#lib/components/layout/SiteFooter.svelte';

	let { data, form } = $props();

	const failed = $derived(form && 'values' in form ? form : null);
	const v = $derived(failed?.values);
	const done = $derived(data.submissions.length > 0 || (form && 'sent' in form));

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
			<a href="https://hackclub.com/slack" target="_blank" rel="noopener">hack club slack</a>.
		</p>
	{:else if data.projects.length === 0}
		<p>
			you haven't saved a track yet. make one in the <a href="/editor">editor</a>, save it, then
			come back here.
		</p>
	{:else}
		<p>
			you can only submit once, so check the <a href="/requirements">requirements</a> first. we'll
			contact you at <b>{data.email}</b>.
		</p>
		{#if !data.open}
			<p class="notice">submissions aren't open yet. you can look, but you can't send it.</p>
		{/if}
		{#if failed}<p class="notice error" role="alert">{failed.error}</p>{/if}

		<form
			method="POST"
			enctype="multipart/form-data"
			onsubmit={(e) => {
				if (sending) e.preventDefault();
				sending = true;
			}}
		>
			<h2>your project</h2>
			<label>
				<span>project name</span>
				<small>pick one of your saved tracks. we'll get its link from here.</small>
				<select name="projectId" required>
					{#each data.projects as p (p.id)}
						<option value={p.id} selected={v?.projectId === p.id}>{p.title} ({p.id})</option>
					{/each}
				</select>
			</label>
			{@render area('description', 'what is your project about?', 'describe how it fits the requirements!')}
			{@render area('features', 'your 2-3 unique features')}
			<label>
				<span>screenshot</span>
				<small>your project in the editor (image, under 5 MB)</small>
				<input
					name="screenshot"
					type="file"
					accept="image/*"
					required
					onchange={(e) => showPreview(e.currentTarget.files?.[0])}
				/>
				{#if preview}<img class="preview" src={preview} alt="your screenshot" />{/if}
			</label>
			{@render area('lapseLinks', 'every lapse timelapse link, comma separated', 'https://lapse.hackclub.com/...', 3)}
			<fieldset>
				<legend>bonuses you did (optional)</legend>
				{#each data.bonuses as b (b)}
					<label class="check">
						<input type="checkbox" name="bonus" value={b} checked={failed?.bonus?.includes(b)} />
						{b}
					</label>
				{/each}
			</fieldset>

			<h2>about you</h2>
			<p class="muted">we need this to check that you're eligible and to send your reward.</p>
			<div class="row">
				{@render text('firstName', 'first name', 'given-name', { value: data.firstName })}
				{@render text('lastName', 'last name', 'family-name')}
			</div>
			<div class="row">
				{@render text('birthday', 'birthday', 'bday', { type: 'date' })}
				{@render text('githubUsername', 'github username (optional)', 'off', { optional: true })}
			</div>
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

			<h2>finally, some feedback</h2>
			{@render area('heardFrom', 'how did you hear about bytebeat?', '', 2)}
			{@render area('doingWell', 'what are we doing well?', '', 2)}
			{@render area('improve', 'how can we improve?', '', 2)}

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
						<span class="muted">{s.status}, {s.createdAt.toLocaleDateString()}</span>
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
