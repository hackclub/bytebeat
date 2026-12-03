<a href="/" class="brand" aria-label="bytebeat home">
	<span>bytebeat</span>
	<img src="/flag-8bit.svg" alt="" width="96" height="34" />
</a>

<style>
	.brand {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		flex: none;
		font-family: var(--pixel);
		font-size: 1rem;
		line-height: 1;
		color: var(--orange);
		text-decoration: none;
	}
	img {
		width: 144px;
		height: auto;
		image-rendering: pixelated;
	}
	@media (max-width: 480px) {
		.brand {
			gap: 0.5rem;
			font-size: 0.7rem;
		}
		img {
			width: 96px;
		}
	}
</style>
