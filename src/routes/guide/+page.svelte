<script lang="ts">
	import { onDestroy } from 'svelte';
	import { GuidePlayer } from '#lib/bytebeat/guide.svelte.ts';
	import Example from '#lib/components/Example.svelte';
	import VolumeNotice from '#lib/components/VolumeNotice.svelte';
	import SiteHeader from '#lib/components/layout/SiteHeader.svelte';
	import SiteFooter from '#lib/components/layout/SiteFooter.svelte';
	import TrackPicker from '#lib/components/TrackPicker.svelte';
	import { track } from '#lib/track.svelte.ts';

	let { data } = $props();

	const gp = new GuidePlayer();
	onDestroy(() => gp.destroy());

	const locked = $derived(track.value === 'individual' && !data.user);

	let current = $state<string | null>(null);
	$effect(() => {
		if (locked) {
			gp.engine.pause();
			return;
		}
		const els = sections
			.map(([id]) => document.getElementById(id))
			.filter((el): el is HTMLElement => el !== null);
		const update = () => {
			let found: string | null = null;
			for (const el of els) if (el.getBoundingClientRect().top <= innerHeight * 0.3) found = el.id;
			current = found;
		};
		update();
		addEventListener('scroll', update, { passive: true });
		return () => removeEventListener('scroll', update);
	});

	const KICK = `kick = (t * 2 & 64) * (~t >> 6 & 63) >> 6
hat = random() * (~t >> 7 & 15)`;
	const LEAD = `scale = [24, 27, 30, 32, 36, 40, 45, 48]
tune = [0, 2, 4, 7, 4, 2, 5, 4]
lead = t * scale[tune[t >> 12 & 7]] >> 2 & 64`;
	const CHORD = `root = [24, 32, 24, 36][t >> 14 & 3]
chord = (t * root >> 3 & 31) + (t * root * 5 >> 5 & 31) + (t * root * 3 >> 4 & 31)`;

	const p = {
		pitch: 't * 6 & 64',
		rhythm: `${KICK}\n\nkick + hat`,
		melody: `${LEAD}\n\n${KICK}\n\nlead + kick + hat`,
		chords: `${LEAD}\n\n${CHORD}\n\n${KICK}\n\nlead + chord + kick + hat`,
		combine: `${LEAD}\n\n${CHORD}\n\n${KICK}\n\nlead * (t >> 16 > 0) + chord + kick + hat`
	};

	const SAW = (() => {
		const w = 640,
			h = 200,
			x0 = 40,
			y0 = 10,
			y1 = 170,
			n = 40,
			step = 16;
		const slot = (w - 4 - x0) / n;
		const bw = slot - 3;
		const bars = Array.from({ length: n }, (_, i) => {
			const t = i * step;
			return { t, x: x0 + 2 + i * slot, y: y1 - ((t & 255) / 255) * (y1 - y0) };
		});
		const marks = [0, 256, 512].map((t) => ({ t, x: x0 + 2 + (t / step) * slot }));
		return { w, h, x0, y0, y1, bw, bars, marks };
	})();

	const sections = [
		['sound', 'sound'],
		['pitch', 'pitch'],
		['rhythm', 'rhythm'],
		['melody', 'melody'],
		['chords', 'chords'],
		['combine', 'combine'],
		['share', 'save and share'],
		['submit', 'submit']
	];
</script>

<svelte:head>
	<title>guide · bytebeat</title>
	<meta name="description" content="learn how bytebeat works and make your first song." />
</svelte:head>

<SiteHeader>
	<a href="/editor" class="btn ghost">editor</a>
</SiteHeader>

<div class="wrap layout">
{#if !locked}
<nav class="side" aria-label="sections">
	<ol class="toc">
		{#each sections as [id, label], i (id)}
			<li>
				<a href="#{id}" class:current={current === id} aria-current={current === id ? 'location' : undefined}>
					<span>{String(i + 1).padStart(2, '0')}</span>
					{label}
				</a>
			</li>
		{/each}
	</ol>
</nav>
{/if}

<main>
	<section class="intro">
		<h1>the guide<sup class="tm">™</sup></h1>
		<p>
			bytebeat started in september 2011, when a programmer viznut posted a video called
			"experimental music from very short c programs" and wrote about it in a blog post,
			<a href="http://countercomplex.blogspot.com/2011/10/algorithmic-symphonies-from-one-line-of.html" target="_blank">algorithmic symphonies from one line of code</a>.
			the idea was that a single line of code, run 8000 times a second, could make actual music.
			people online started sharing their own one-liners, and that's how bytebeat became a thing.
		</p>
		<p>
			this guide will explain how bytebeat works one concept at a time, and walk you through
			making a short song with drums, a melody and chords! this guide should
			only take about an hour. if you don't understand anything, try searching it up,
			or ask someone in the <a href="https://hackclub.enterprise.slack.com/archives/C0CPN3ETGS2" target="_blank" rel="noopener">#bytebeat-help</a> on Slack for help.
		</p>
		<p>
			you'll be able to play and edit every example in the guide! these orange boxes are small
			snippets of code; make sure you're continuing to make your own version with the
			<a href="/editor" target="_blank">editor</a> as you go along the guide.
		</p>
		<TrackPicker question="are you doing this on your own or with your club?" />
		{#if track.value === 'individual'}
			<p class="callout">
				since you're doing this on your own, you'll have to log in on the top right with hack club
				auth. then, make sure to use
				<a href="https://lapse.hackclub.com" target="_blank" rel="noopener">lapse.hackclub.com</a> to
				record the time you spent using this guide to make a project!
			</p>
			{#if locked}
				<p class="callout" role="status">
					hey, you haven't logged in! <a href="/auth/login?next=/guide">log in</a> to see the guide.
				</p>
			{:else}
				<p class="callout">
					make sure you're recording with lapse, and make sure you have the
					<a href="/editor" target="_blank">editor</a> open!
				</p>
			{/if}
		{:else if track.value === 'club'}
			<p class="callout">
				make sure you're in person at your club when you do this, and make sure you have the
				<a href="/editor" target="_blank">editor</a> open!
			</p>
		{/if}
		{#if !locked}
			<Example
				{gp}
				id="preview"
				code={p.combine}
				hideCode
				title="here's what your song might sound like:"
			/>
		{/if}
	</section>

	{#if !locked}

	<section id="sound">
		<h2><span>01</span> sound</h2>
		<p>
			to play sounds, a speaker moves back and forth, and  digital audio tells it how to move through
			list of numbers called samples.
		</p>
		<p>
			in bytebeat, you'll write a formula that makes those samples. the computer counts a number
			<code>t</code> that starts at 0 and goes up by one 8,000 times a second. each
			time your formula runs, that answer the computer gets is what the speaker will play. the simplest formula is just <code>t</code>:
		</p>
		<Example {gp} id="sound-t" code="t" />
		<p>however, that doesn't sound that good...</p>
		<p>
			computers store numbers as <b>bits</b>, which are just 0s and 1s. 8 bits together make a
			<b>byte</b>, and a byte can only hold the numbers 0 to 255. bytebeat keeps just one byte of
			your answer (hence the name), so anything past 255 wraps back around to 0,
			like a clock going from 12 back to 1.
		</p>
		<p>
			so as <code>t</code> counts up, the output climbs from 0 to 255, drops back to 0 and climbs
			again:
		</p>
		<figure class="chart">
			<svg
				viewBox="0 0 {SAW.w} {SAW.h}"
				role="img"
				aria-label="bar chart: as t goes from 0 to 640, the output climbs from 0 to 255, drops to 0 at t = 256, climbs again, and drops again at t = 512"
			>
				<line class="axis" x1={SAW.x0} y1={SAW.y0} x2={SAW.x0} y2={SAW.y1} />
				<line class="axis" x1={SAW.x0} y1={SAW.y1} x2={SAW.w - 4} y2={SAW.y1} />
				<text class="lbl" x={SAW.x0 - 6} y={SAW.y0 + 4} text-anchor="end">255</text>
				<text class="lbl" x={SAW.x0 - 6} y={SAW.y1} text-anchor="end">0</text>
				{#each SAW.bars as b (b.t)}
					<rect class="bar" x={b.x} y={b.y} width={SAW.bw} height={SAW.y1 - b.y} />
				{/each}
				{#each SAW.marks as m (m.t)}
					<text class="lbl" x={m.x} y={SAW.y1 + 18} text-anchor="start">t = {m.t}</text>
				{/each}
			</svg>
			<figcaption>
				every 256th sample, the output will wrap back to 0!
			</figcaption>
		</figure>
		<p>
			this type of shape is called a <b>sawtooth wave</b>, because it looks like the teeth of a saw. you just
			heard it as a low buzz.
		</p>
		<p class="callout">
			math is scary! bytebeat uses a bit of it, but we'll keep it simple and go through it slowly,
			one step at a time.
		</p>
		<p>so how low is that buzz? let's work it out:</p>
		<ol class="plain">
			<li>
				the computer plays <b>8,000 samples every second</b>. that's how fast <code>t</code> counts
				up.
			</li>
			<li>
				one climb of the wave goes from 0 up to 255, then wraps. counting the 0, that's
				<b>256 samples</b> for one climb.
			</li>
			<li>
				how many climbs fit in one second? split the 8,000 samples into groups of 256:
				8000 ÷ 256 = <b>31.25</b>. so the wave repeats 31.25 times every second.
			</li>
			<li>
				<b>hertz (hz)</b> just means "times per second". the wave repeats 31.25 times a second, so
				the note is <b>31.25 hz</b>.
			</li>
			<li>
				more hz means a higher note. 31.25 hz is really low, close to the lowest notes people can
				hear, which is why it sounds like a buzz.
			</li>
		</ol>
		<p class="eq">8,000 samples a second ÷ 256 samples a climb = <b>31.25 hz</b></p>
		<p>
			go to the <a href="/editor" target="_blank">editor</a> and see how <code>t</code> sounds.
		</p>
	</section>

	<section id="pitch">
		<h2><span>02</span> pitch</h2>
		<p>
			<b>pitch</b> is how high or low a sound is. the faster the speaker moves back and forth, the
			higher it sounds.
		</p>
		<p>
			to raise the pitch, make the wave repeat faster. <code>t * 2</code> climbs twice as fast as
			<code>t</code>, so it wraps around twice as often and wil play a higher note. same steps as
			before: <code>t * 2</code> reaches 256 in only 128 samples, so one climb is 128 samples, and
			8000 ÷ 128 = 62.5 climbs a second:
		</p>
		<p class="eq">
			8000 samples a second × 2 ÷ 256 = <b>62.5 hz</b> ≈ the note <b>B1</b>
		</p>
		<Example {gp} id="pitch-2" code="t * 2" />
		<p>
			as the frequency is 31.25 hz times the number, every time you double the number, the note will go
			up one octave. try changing the 2 to a 4, then 8, then 16 while it plays.
		</p>
		<p>
			values in between will accordingly give notes that are higgher. <code>t * 3</code> plays a fifth above
			<code>t * 2</code>.
		</p>
		<p>
			the sawtooth is one example waveform. the short sequence <code>&amp; 128</code> keeps a single bit of the result, so the
			output jumps between 0 and 128 with nothing in between. this is what's called a square wave, when a note
			is kept with only hollower sound, like an old game console.
		</p>
		<Example {gp} id="pitch-square" code="t * 4 & 128" />
		<p>
			your code will run left to right, so <code>*</code> runs before <code>&amp;</code>, and <code>t * 4 &amp; 128</code> means
			<code>(t * 4) &amp; 128</code>. <code>&amp; 64</code> which will make a smaller jump, so it's quieter.
			you'll need that later, when several sounds play at once.
		</p>
		<p>
			change your project to a quiet square wave. 6 × 31.25 = 187.5 hz, which will be the lowest
			note of your melody.
		</p>
		<Example {gp} id="p-pitch" code={p.pitch} project="step 2" tools={false} />
	</section>

	<section id="rhythm">
		<h2><span>03</span> rhythm</h2>
		<p>
			rhythm needs something that changes much slower than the sound. <code>&gt;&gt;</code> wil shift
			the bits of a number to the right, which divides by a power of two and drops the
			remainder. <code>t &gt;&gt; 11</code> is <code>t</code> divided by 2048, so it goes up by one
			every 2048 samples(which is about a quarter of a second). that's what's called a beat counter.
		</p>
		<p>
			<code>&amp; 1</code> keeps the lowest bit, so <code>t &gt;&gt; 11 &amp; 1</code> goes 0, 1, 0,
			1, one step per beat. multiply a sound by it and the sound turns off and on:
		</p>
		<Example {gp} id="rhythm-gate" code="(t * 8 & 128) * (t >> 11 & 1)" />
		<p>
			for a pattern, write the beats as a binary number. each 1 is a hit and each 0 is a rest,
			read from right to left. <code>t &gt;&gt; 11 &amp; 7</code> counts 0 to 7, and shifting the
			pattern by that much picks out one bit:
		</p>
		<Example
			{gp}
			id="rhythm-pattern"
			code={'pattern = 0b10110101\nhit = pattern >> (t >> 11 & 7) & 1\n\nhit * (t * 8 & 128)'}
		/>
		<p>
			you can write more than one line. the lines above the last one set variables, and the last
			line is the sound.
		</p>
		<p>
			the last line starts with <code>hit</code> and not <code>(</code> on purpose. javascript
			joins a line that starts with <code>(</code> or <code>[</code> onto the line above it, so
			<code>(t * 8 &amp; 128) * hit</code> would break. if you need a bracket first, end the line
			above with <code>;</code>.
		</p>
		<p>
			since drums don't always need to be on, they'll hit once and fade out. <code>~t</code> flips every bit of
			<code>t</code>, so <code>~t &gt;&gt; 4 &amp; 127</code> counts down from 127 to 0, once
			per beat. multiply by it and each beat starts loud and fades:
		</p>
		<Example {gp} id="rhythm-decay" code="(t * 8 & 255) * (~t >> 4 & 127) >> 7" />
		<p>
			the <code>&gt;&gt; 7</code> at the end divides by 128 to bring the result back under 256.
		</p>
		<p>
			a kick drum is the same idea with a very low note, fading over half a second. for a hi-hat,
			use noise: <code>random()</code> gives a different number every sample, which sounds like
			hiss. adding two sounds together plays both. replace your project with this:
		</p>
		<Example {gp} id="p-rhythm" code={p.rhythm} project="step 3" />
	</section>

	<section id="melody">
		<h2><span>04</span> melody</h2>
		<p>
			a melody is a list of notes that changes over time. put the numbers in an
			<!-- links to mdn for anyone who hasn't seen an array before -->
			<a href="https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array" target="_blank">array</a> and use a
			counter to pick one:
		</p>
		<Example {gp} id="melody-array" code="t * [4, 5, 6, 8][t >> 12 & 3] & 128" />
		<p>
			<code>t &gt;&gt; 12 &amp; 3</code> goes 0, 1, 2, 3 and repeats, moving on every half second.
			<code>[4, 5, 6, 8][...]</code> picks the number at that position.
		</p>
		<p>
			4, 5, 6 and 8 sound good together, but that's only four notes. for more, use a scale. these
			numbers are the major scale (do re mi fa so la ti do) as whole-number ratios. do is 24 and
			the do an octave up is 48:
		</p>
		<Example
			{gp}
			id="melody-scale"
			code={'scale = [24, 27, 30, 32, 36, 40, 45, 48]\nt * scale[t >> 12 & 7] >> 2 & 128'}
		/>
		<p>
			this plays the scale going up. <code>&gt;&gt; 2</code> divides by 4 so the notes aren't too
			high.
		</p>
		<p>
			now write a tune as positions in the scale, where 0 is the first note and 7 is the last.
			add it to your project, and change the numbers in <code>tune</code> to make it yours:
		</p>
		<Example {gp} id="p-melody" code={p.melody} project="step 4" />
	</section>

	<section id="chords">
		<h2><span>05</span> chords</h2>
		<p>
			a chord is a few notes played at once. you already know how: add them. keep each one small
			so the total stays under 256. if it goes over, it wraps around and crackles.
		</p>
		<Example {gp} id="chords-major" code="(t * 4 & 64) + (t * 5 & 64) + (t * 6 & 64)" />
		<p>4, 5 and 6 make a major chord. try 10, 12 and 15 for a minor one, which sounds sadder.</p>
		<p>
			songs move between chords. this picks a root note every two seconds and builds a chord on
			it. the three parts are root ÷ 8, root × 5 ÷ 32 and root × 3 ÷ 16. that's the same 4 : 5 : 
			6 shape, an octave under the melody:
		</p>
		<Example
			{gp}
			id="chords-prog"
			code={'root = [24, 32, 24, 36][t >> 14 & 3]\nchord = (t * root >> 3 & 31) + (t * root * 5 >> 5 & 31) + (t * root * 3 >> 4 & 31)\n\nchord'}
		/>
		<p>
			the roots are F♯, B, F♯ and C♯. add the chords to your project:
		</p>
		<Example {gp} id="p-chords" code={p.chords} project="step 5" />
		<p class="muted">
			the parts add up to at most 64 + 93 + 63 + 15 = 235, which stays under 256.
		</p>
	</section>

	<section id="combine">
		<h2><span>06</span> combine</h2>
		<p>
			you have all the parts. now arrange them so the song changes over time. a comparison gives 0
			when it's false and 1 when it's true. <code>t &gt;&gt; 16 &gt; 0</code> is false for the
			first 8 seconds and true after that, so multiplying the lead by it brings the melody in at
			8 seconds:
		</p>
		<Example {gp} id="p-combine" code={p.combine} project="step 6" />
		<p>that's the whole song. some ways to make it your own:</p>
		<ul class="plain">
			<li>change <code>tune</code> and <code>root</code> to write your own parts.</li>
			<li>use a binary pattern from step 3 so the hat only plays on some beats.</li>
			<li>use <code>t &gt;&gt; 17 &amp; 1</code> to switch between two tunes every 16 seconds.</li>
			<li>change <code>&gt;&gt; 2</code> in the lead to <code>&gt;&gt; 1</code> to move it up an octave.</li>
		</ul>
	</section>

	<section id="share">
		<h2><span>07</span> save and share</h2>
		<p>
			in the editor, press save (or <kbd>ctrl</kbd>+<kbd>s</kbd>). you'll get a link to your song
			that anyone can open.
		</p>
		{#if track.value === 'club'}
			<p class="callout">
				at a club workshop you don't need to log in. every save makes a new link, so send the
				newest one to your club leader.
			</p>
		{:else}
			<p>
				log in first, and your song is saved to your account. saving again updates the same link.
				if you open someone else's link, saving makes your own copy.
			</p>
		{/if}
		<h3>if something sounds wrong</h3>
		<ul class="plain">
			<li>
				a line that starts with <code>(</code> or <code>[</code> joins onto the line above it. end
				the line above with <code>;</code>.
			</li>
			<li>
				crackling usually means the parts add up to more than 255. use smaller <code>&amp;</code>
				numbers.
			</li>
			<li>
				math functions work without <code>Math.</code>, like <code>sin(t)</code> or
				<code>random()</code>.
			</li>
			<li>
				the editor also has a signed and floatbeat mode, which will treat the result as −128 to 127 or
				−1 to 1. this guide uses classic mode (0 to 255).
			</li>
		</ul>
		<!-- points people to /references once they've finished the guide -->
		<p>
			for a cheat sheet of operators, timings and more examples, check the
			<a href="/references">references</a>.
		</p>
		<p><a href="/editor" class="btn">open the editor</a></p>
	</section>

	<section id="submit">
		<h2><span>08</span> submit</h2>
		<p>finished your song and saved it? you're ready to submit!</p>
		{#if track.value === 'individual'}
			<p class="callout">
				make sure your <a href="https://lapse.hackclub.com" target="_blank" rel="noopener">lapse</a>
				recording covers the time you spent on it.
			</p>
		{:else if track.value === 'club'}
			<p class="callout">
				before you submit, write a description under the editor explaining what your song is about,
				then save. your club leader reads it when they look at your song!
			</p>
		{/if}
		<p>
			before you submit, check your song against the <a href="/requirements">requirements</a> to
			make sure it matches all of them!
		</p>
		<p><a href="/submit" class="btn">ready to submit? click here</a></p>
	</section>
	{/if}
</main>
</div>

<VolumeNotice />

<SiteFooter />

<style>

	.layout {
		max-width: 1120px;
		display: grid;
		grid-template-columns: 13rem minmax(0, 760px);
		gap: 3rem;
	}
	.side {
		position: sticky;
		top: 0;
		align-self: start;
		max-height: 100vh;
		overflow-y: auto;
		padding-top: 3rem;
	}
	main {
		grid-column: 2;
		min-width: 0;
	}
	section {
		padding-top: 3.5rem;
		scroll-margin-top: 1rem;
	}
	.callout {
		padding: 0.6rem 0.9rem;
		border-left: 2px solid var(--orange);
		background: var(--navy-2);
	}
	.intro {
		padding-top: 3rem;
	}
	h1 {
		font-size: clamp(1.6rem, 7vw, 3rem);
		color: var(--orange);
		margin-bottom: 1.5rem;
	}
	.tm {
		font-family: var(--mono);
		font-size: 0.35em;
		vertical-align: super;
		margin-left: 0.2em;
	}
	h2 {
		font-size: 1.4rem;
		margin-bottom: 1.4rem;
		display: flex;
		align-items: baseline;
		gap: 0.9rem;
	}
	h2 span {
		font-size: 0.9rem;
		color: var(--muted);
	}
	h3 {
		font-size: 0.75rem;
		margin: 2rem 0 1rem;
	}
	.muted {
		color: var(--muted);
		font-size: 0.9rem;
	}
	kbd {
		font-family: var(--mono);
		font-size: 0.85rem;
		border: 1px solid var(--line);
		padding: 0 0.3rem;
	}

	.toc {
		list-style: none;
		padding: 0;
		margin: 0;
		border-left: 2px solid var(--line);
		display: flex;
		flex-direction: column;
	}
	.toc a {
		display: block;
		padding: 0.4rem 0.9rem;
		margin-left: -2px;
		border-left: 2px solid transparent;
		color: var(--muted);
		text-decoration: none;
	}
	.toc a:hover {
		color: var(--text);
	}
	.toc a.current {
		color: var(--orange);
		border-left-color: var(--orange);
	}
	.toc span {
		font-family: var(--pixel);
		font-size: 0.6rem;
		margin-right: 0.4rem;
	}

	@media (max-width: 900px) {
		.layout {
			display: block;
		}
		.side {
			position: static;
			max-height: none;
			padding-top: 2rem;
		}
		.toc {
			border: 2px solid var(--line);
			padding: 0.6rem;
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		}
		.toc a {
			margin-left: 0;
			border-left: none;
			padding: 0.3rem 0.4rem;
		}
	}

	.eq {
		padding: 0.6rem 0.9rem;
		border-left: 2px solid var(--orange);
		background: var(--navy-2);
		font-size: 0.95rem;
	}
	.eq b {
		color: var(--orange);
		font-weight: 400;
	}

	.chart {
		margin: 1.2rem 0;
		padding: 1rem;
		background: var(--navy-2);
		border: 2px solid var(--line);
	}
	.chart svg {
		display: block;
		width: 100%;
		height: auto;
	}
	.chart .bar {
		fill: var(--orange);
	}
	.chart .axis {
		stroke: var(--line);
		stroke-width: 2;
	}
	.chart .lbl {
		fill: var(--muted);
		font-family: var(--mono);
		font-size: 13px;
	}
	.chart figcaption {
		margin-top: 0.6rem;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.plain {
		padding-left: 1.4rem;
	}
	.plain li {
		margin-bottom: 0.5rem;
	}
	.plain li::marker {
		color: var(--orange);
	}
</style>
