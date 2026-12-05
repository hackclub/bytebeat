<script lang="ts">
	import { untrack } from 'svelte';
	import type { PageData } from './$types';

	let { submission: s, reviewerSlackId }: { submission: PageData['submissions'][number]; reviewerSlackId: string | null } =
		$props();

	let decision = $state('');
	let hours = $state(untrack(() => s.lapse.hours));
	let mine = $state('');

	const day = (d: Date) => d.toISOString().slice(0, 10);
	const mention = (id: string | null) => (id ? `<@${id}>` : 'unknown');

	const generated = $derived.by(() => {
		const deflated = s.lapse.hours - hours;
		const timed = s.lapse.links.filter((l) => l.time);
		return [
			`This project was approved for ${hours} hours` +
				(deflated >= 0.05 ? ` (deflated by ${Math.round(deflated * 10) / 10} hours from ${s.lapse.hours} hours of Lapse time).` : '.'),
			`The user ${s.username ?? s.firstName ?? 'unknown'} (${mention(s.slackId)}) has completed bytebeat's guide` +
				(s.bonuses.length ? `, including the optional bonuses (${s.bonuses.join(', ')}),` : '') +
				` to make this project, "${s.title}". In doing so they have done:\n${s.airtable?.features || '(no features listed)'}`,
			mine.trim(),
			s.hackatime.length &&
				`Hackatime project${s.hackatime.length === 1 ? '' : 's'} submitted:\n` +
					s.hackatime
						.map((p) => `- ${p.name}: ${p.lapse ?? 'unknown'} of Lapse in ${p.count} timelapse${p.count === 1 ? '' : 's'}, ${p.coding ?? 'unknown'} coding`)
						.join('\n'),
			timed.length &&
				`This project has ${timed.length} timelapse${timed.length === 1 ? '' : 's'} recorded with Lapse:\n` +
					timed.map((l) => `- ${l.link} (${l.time})`).join('\n'),
			`The project was submitted on ${day(s.createdAt)}.\nThe project was approved on ${day(new Date())} by ${mention(reviewerSlackId)}.`
		]
			.filter(Boolean)
			.join('\n\n');
	});
</script>

<form method="POST">
	<input type="hidden" name="id" value={s.id} />
	<label>
		<span>decision</span>
		<select name="decision" bind:value={decision} required>
			<option value="" disabled>pick one</option>
			<option value="approved">approve</option>
			<option value="changes">needs changes</option>
		</select>
	</label>
	{#if decision === 'approved'}
		<label>
			<span>approved hours <span class="muted">(lapse: {s.lapse.hours})</span></span>
			<input name="hours" type="number" min="0.1" step="0.1" bind:value={hours} required />
		</label>
	{/if}
	<label>
		<span>note for them (sent in the dm)</span>
		<textarea name="note" rows="3" required maxlength="2000"></textarea>
	</label>
	{#if decision === 'approved'}
		<label>
			<span>unified justification <span class="muted">(goes in the middle of the full text below)</span></span>
			<textarea rows="5" required maxlength="8000" bind:value={mine}></textarea>
		</label>
		<input type="hidden" name="justification" value={generated} />
		<details>
			<summary>full justification sent to airtable</summary>
			<pre>{generated}</pre>
		</details>
	{/if}
	<div class="actions">
		<button class="btn" disabled={!decision}>submit</button>
	</div>
</form>

<style>
	form {
		margin-top: 1.2rem;
		display: flex;
		flex-direction: column;
		gap: 0.8rem;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	textarea,
	select,
	input {
		font: inherit;
		color: inherit;
		background: var(--navy);
		border: 2px solid var(--line);
		padding: 0.6rem 0.8rem;
	}
	.actions {
		display: flex;
		gap: 0.8rem;
		flex-wrap: wrap;
	}
	.muted {
		color: var(--muted);
	}
	summary {
		cursor: pointer;
		color: var(--muted);
	}
	pre {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font: inherit;
		font-size: 0.85rem;
		padding: 0.6rem 0.8rem;
		border: 2px solid var(--line);
		background: var(--navy);
	}
</style>
