<script lang="ts">
	import { page } from '$app/state';
	import SiteHeader from '#lib/components/layout/SiteHeader.svelte';
</script>

<svelte:head>
	<title>{page.status} · bytebeat</title>
</svelte:head>

<SiteHeader>
	<a href="/" class="btn ghost">home</a>
</SiteHeader>

<main class="wrap">
	<h1>{page.status}</h1>
	<img src="/images/error.jpg" alt="a cat staring at the camera with its tongue out" width="415" height="739" />
	<p class="muted">
		{page.status === 404 ? "this page doesn't exist." : (page.error?.message ?? 'something broke.')}
	</p>
	<a href="/" class="btn">go home</a>
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		text-align: center;
		padding-bottom: 3rem;
	}
	img {
		max-width: min(100%, 320px);
		height: auto;
		border: 2px solid var(--line);
	}
	.muted {
		color: var(--muted);
	}
</style>
