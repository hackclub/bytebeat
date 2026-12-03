<script lang="ts">
	let {
		user,
		size = 24
	}: {
		user: { username: string | null; firstName: string | null; avatar: string | null };
		size?: number;
	} = $props();

	const name = $derived(user.username ?? user.firstName ?? 'profile');
</script>

<a href="/profile" class="me" style:--size="{size}px">
	{#if user.avatar}
		<img src={user.avatar} alt="" width={size} height={size} />
	{:else}
		<span class="empty" aria-hidden="true">{name[0]}</span>
	{/if}
	<span class="name">{name}</span>
</a>

<style>
	.me {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		flex: none;
		margin-left: auto;
		color: inherit;
		font-size: 0.9rem;
		text-decoration: none;
	}
	.me:hover .name {
		color: var(--orange);
	}
	.name {
		max-width: 10rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	img,
	.empty {
		width: var(--size);
		height: var(--size);
		flex: none;
		border: 2px solid var(--line);
	}
	img {
		object-fit: cover;
		image-rendering: pixelated;
	}
	.empty {
		display: grid;
		place-items: center;
		background: var(--navy-2);
		color: var(--orange);
		line-height: 1;
	}
</style>
