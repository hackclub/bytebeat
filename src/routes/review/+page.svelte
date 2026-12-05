<script lang="ts">
	import SiteHeader from '#lib/components/layout/SiteHeader.svelte';
	import ReviewForm from './ReviewForm.svelte';

	let { data, form } = $props();

	const STATUS: Record<string, string> = {
		pending: 'waiting for review',
		approved: 'approved',
		changes: 'needs changes'
	};
	const FILTERS = ['pending', 'changes', 'approved', 'all'] as const;
	let filter = $state<(typeof FILTERS)[number]>('pending');
	const shown = $derived(
		data.submissions.filter((s) => filter === 'all' || s.status === filter)
	);
	const count = (f: string) =>
		f === 'all' ? data.submissions.length : data.submissions.filter((s) => s.status === f).length;
</script>

<svelte:head>
	<title>review · bytebeat</title>
</svelte:head>

<SiteHeader>
	<a href="/editor" class="btn ghost">editor</a>
</SiteHeader>

<main class="wrap">
	<h1>review</h1>

	{#if data.airtableFailed}
		<p class="notice" role="alert">
			couldn't load airtable, so features, bonuses and screenshots are missing. try reloading.
		</p>
	{/if}

	<div class="filters" role="group" aria-label="show">
		{#each FILTERS as f (f)}
			<button class="btn" class:ghost={filter !== f} aria-pressed={filter === f} onclick={() => (filter = f)}>
				{f === 'all' ? 'all' : STATUS[f]} ({count(f)})
			</button>
		{/each}
	</div>

	{#if shown.length === 0}
		<p class="muted">nothing here.</p>
	{/if}

	{#each shown as s (s.id)}
		<article>
			<header>
				<h2><a href="/editor/{s.projectId}" target="_blank">{s.title}</a></h2>
				<span class="status {s.status}">{STATUS[s.status] ?? s.status}</span>
			</header>
			<p class="muted">
				{s.username ?? s.firstName ?? 'someone'} · {s.email || 'no email'} ·
				{#if s.slackId}<a href="https://hackclub.slack.com/team/{s.slackId}" target="_blank" rel="noopener">slack {s.slackId}</a>{:else}<b>no slack id, they won't get a dm</b>{/if}
				· {s.createdAt.toLocaleString()}
			</p>

			<div class="cols">
				<div>
					<h3>what it's about</h3>
					<p class="text">{s.description}</p>
					<h3>unique features</h3>
					<p class="text">{s.airtable?.features || '—'}</p>
					<h3>bonuses</h3>
					<p class="text">{s.bonuses.join(', ') || 'none'}</p>
					{#if s.hackatime.length}
						<h3>hackatime projects</h3>
						<ul>
							{#each s.hackatime as p (p.name)}
								<li>
									<b>{p.name}</b> · {p.coding ?? '?'} coding
									{#if s.lapse.reached}
										· {p.lapse} lapse ({p.count})
										{#if p.count === 0}<b class="warn">only coding time, no lapses</b>{/if}
										{#if p.hidden}<span class="muted">+{p.hidden} unlisted we can't see</span>{/if}
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
					<h3>lapse</h3>
					<p>
						{#if s.lapseAdmin}
							<a href={s.lapseAdmin} target="_blank" rel="noopener">their lapse account (admin)</a>
						{:else}
							<span class="muted">no lapse account found for their hackatime id</span>
						{/if}
					</p>
					{#if !s.lapse.reached}
						<p class="warn">couldn't reach lapse, so the time isn't checked. try reloading.</p>
					{/if}
					<ul>
						{#each s.lapse.links as l (l.link)}
							<li>
								<a href={l.link} target="_blank" rel="noopener">{l.link}</a>
								{#if s.lapse.reached}
									{#if l.time === null}
										<b class="warn">not found</b>
									{:else}
										· {l.time}
										{#if l.processing}<b class="warn">still processing</b>{/if}
										{#if l.mine === false}<b class="warn">not theirs (@{l.owner})</b>{/if}
										{#if l.mine === null}<span class="muted">(can't tell who recorded it)</span>{/if}
									{/if}
								{/if}
							</li>
						{/each}
					</ul>
					{#if s.lapse.reached}
						<p class:warn={s.lapse.short}>
							<b>total {s.lapse.total}</b> · needs {s.lapse.needed}{s.lapse.short ? ', too short!' : ''}
						</p>
					{/if}
				</div>
				{#if s.airtable?.screenshot}
					<a href={s.airtable.screenshot} target="_blank" rel="noopener" class="shot">
						<img src={s.airtable.screenshot} alt="screenshot of {s.title}" />
					</a>
				{/if}
			</div>

			{#if form?.id === s.id && 'dmSent' in form}
				<p class="notice" role="status">
					marked {STATUS[form.decision ?? ''] ?? form.decision}.
					{form.dmSent ? 'they got a slack dm.' : "the slack dm didn't send (check the server log)."}
				</p>
			{/if}
			{#if form?.id === s.id && 'error' in form}
				<p class="notice" role="alert">{form.error}</p>
			{/if}

			<ReviewForm submission={s} reviewerSlackId={data.reviewerSlackId} />
		</article>
	{/each}
</main>

<style>
	main {
		max-width: 960px;
		padding-top: 3rem;
	}
	h1 {
		font-size: clamp(1.6rem, 7vw, 3rem);
		color: var(--orange);
		margin-bottom: 1.5rem;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
		margin-bottom: 1.5rem;
	}
	article {
		margin-bottom: 1.5rem;
		padding: 1.2rem;
		border: 2px solid var(--line);
		background: var(--navy-2);
	}
	article header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
		flex-wrap: wrap;
	}
	h2 {
		font-size: 1rem;
		margin: 0;
	}
	h3 {
		font-size: 0.7rem;
		color: var(--muted);
		margin: 1rem 0 0.4rem;
	}
	.status {
		font-size: 0.85rem;
		padding: 0.1rem 0.5rem;
		border: 2px solid var(--line);
	}
	.status.approved {
		border-color: #3fb950;
		color: #3fb950;
	}
	.status.changes,
	.status.pending {
		border-color: var(--orange);
		color: var(--orange);
	}
	.warn {
		color: #ff6b6b;
	}
	.text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		margin: 0;
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 1.5rem;
		align-items: start;
	}
	.shot img {
		display: block;
		max-width: 280px;
		border: 2px solid var(--line);
	}
	ul {
		margin: 0;
		padding-left: 1.2rem;
		overflow-wrap: anywhere;
	}
	.notice {
		padding: 0.6rem 0.9rem;
		border-left: 2px solid var(--orange);
		background: var(--navy);
	}
	.muted {
		color: var(--muted);
		font-size: 0.9rem;
	}
	@media (max-width: 700px) {
		.cols {
			grid-template-columns: 1fr;
		}
	}
</style>
