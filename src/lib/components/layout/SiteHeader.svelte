<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import Brand from './Brand.svelte';
	import UserBadge from './UserBadge.svelte';

	let { home = false, children }: { home?: boolean; children?: Snippet } = $props();
</script>

<header class="wrap bar">
	{#if home}
		<a href="https://hackclub.com" class="flag">
			<img src="/flag-8bit.svg" alt="Hack Club" width="96" height="34" />
		</a>
	{:else}
		<Brand />
	{/if}
	<div class="actions">
		{@render children?.()}
		{#if !home}
			{#if page.data.user}
				<UserBadge user={page.data.user} size={32} />
			{:else}
				<a href="/auth/login?next={encodeURIComponent(page.url.pathname)}" class="btn">log in</a>
			{/if}
		{/if}
	</div>
</header>

<style>
	.bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
		padding-top: 1rem;
		padding-bottom: 1rem;
		border-bottom: 2px solid var(--line);
	}
	.actions {
		margin-left: auto;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.8rem;
		flex-wrap: wrap;
	}
	.flag {
		display: block;
		line-height: 0;
	}
	.flag img {
		width: 192px;
		height: auto;
		image-rendering: pixelated;
	}
</style>
