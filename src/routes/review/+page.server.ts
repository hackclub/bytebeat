import { error, fail } from '@sveltejs/kit';
import { desc, eq } from 'drizzle-orm';
import { reviewInfo, type ReviewInfo } from '#lib/server/airtable.ts';
import { isReviewer } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { projects, submissions, users } from '#lib/server/db/schema.ts';
import { dm, messages } from '#lib/server/slack.ts';
import { checkLapses, formatTime, neededSeconds } from '#lib/server/lapse.ts';

const DECISIONS = ['approved', 'changes'] as const;

function guard(user: App.Locals['user']) {
	if (!isReviewer(user)) error(404, 'Not Found');
}

export const load = async ({ locals }) => {
	guard(locals.user);

	const [rows, airtable] = await Promise.all([
		db
			.select({
				id: submissions.id,
				status: submissions.status,
				createdAt: submissions.createdAt,
				description: submissions.description,
				lapseUrl: submissions.lapseUrl,
				projectId: projects.id,
				title: projects.title,
				username: users.username,
				firstName: users.firstName,
				email: users.email,
				slackId: users.slackId,
				hackatimeUserId: users.hackatimeUserId
			})
			.from(submissions)
			.innerJoin(users, eq(users.id, submissions.userId))
			.innerJoin(projects, eq(projects.id, submissions.projectId))
			.orderBy(desc(submissions.createdAt)),
		reviewInfo().catch((err) => {
			console.error('could not load airtable for review:', err);
			return null;
		})
	]);

	const list = await Promise.all(
		rows.map(async ({ lapseUrl, hackatimeUserId, ...r }) => {
			const info = (airtable?.get(String(hackatimeUserId)) ?? null) as ReviewInfo | null;
			const links = lapseUrl.split(/[\s,]+/).filter(Boolean);
			const lapse = await checkLapses(links, { slackId: r.slackId, hackatimeId: hackatimeUserId });
			const claimed = info?.extra.match(/^Bonuses: (.+)$/m)?.[1].split(',').length ?? 0;
			const needed = neededSeconds(claimed);
			return {
				...r,
				airtable: info,
				lapse: {
					reached: lapse.reached,
					links: lapse.reached
						? lapse.lapses.map((l) => ({
								link: l.link,
								time: l.found ? formatTime(l.seconds) : null,
								processing: l.processing,
								mine: l.mine,
								owner: l.owner?.handle ?? null
							}))
						: links.map((link) => ({ link, time: null, processing: false, mine: null, owner: null })),
					total: formatTime(lapse.seconds),
					needed: formatTime(needed),
					short: lapse.reached && lapse.seconds < needed
				}
			};
		})
	);

	return { airtableFailed: airtable === null, submissions: list };
};

export const actions = {
	default: async ({ locals, request, url }) => {
		guard(locals.user);
		const form = await request.formData();
		const id = Number(form.get('id'));
		const decision = String(form.get('decision'));
		const note = String(form.get('note') ?? '').trim().slice(0, 2000);
		if (!Number.isInteger(id) || !DECISIONS.includes(decision as (typeof DECISIONS)[number]))
			return fail(400, { id, error: 'pick approve or needs changes.' });
		if (!note) return fail(400, { id, error: 'write a note for them first.' });

		const [row] = await db
			.update(submissions)
			.set({ status: decision })
			.where(eq(submissions.id, id))
			.returning({ userId: submissions.userId, projectId: submissions.projectId });
		if (!row) return fail(404, { id, error: 'that submission is gone.' });

		const [who] = await db
			.select({ slackId: users.slackId, email: users.email, title: projects.title })
			.from(users)
			.innerJoin(projects, eq(projects.id, row.projectId))
			.where(eq(users.id, row.userId))
			.limit(1);
		const text =
			decision === 'approved'
				? messages.approved(who.title, note, who.email)
				: messages.changes(who.title, note, `${url.origin}/submit/individual`);
		return { id, decision, dmSent: await dm(who.slackId, text) };
	}
};
