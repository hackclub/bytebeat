<script lang="ts">
	let { links = [] }: { links?: { href: string; label: string }[] } = $props();

	const commit = __COMMIT__;
</script>

<footer class="wrap">
	{#if links.length}
		<nav>
			{#each links as l (l.href)}
				<a href={l.href}>{l.label}</a>
			{/each}
		</nav>
	{/if}
	<span class="muted">made by Hack Clubbers for Hack Clubbers!</span>
	{#if !links.length && commit}
		<a href="https://github.com/hackclub/bytebeat/commit/{commit}" target="_blank" rel="noopener">
			commit {commit.slice(0, 7)}
		</a>
	{/if}
</footer>

<style>
	footer {
		margin-top: 4rem;
		padding-top: 1.5rem;
		padding-bottom: 2rem;
		border-top: 2px solid var(--line);
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
		font-size: 0.85rem;
	}
	nav {
		display: flex;
		gap: 1.5rem;
		flex-wrap: wrap;
	}
	.muted {
		color: var(--muted);
	}
</style>
