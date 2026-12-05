import { error, fail } from '@sveltejs/kit';
import { desc, eq } from 'drizzle-orm';
import { reviewInfo, upsertRecord, type ReviewInfo } from '#lib/server/airtable.ts';
import { isReviewer } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { projects, submissions, users } from '#lib/server/db/schema.ts';
import { dm, messages } from '#lib/server/slack.ts';
import { checkLapses, formatTime, lapseUserId, lapsesForProjects, neededSeconds } from '#lib/server/lapse.ts';
import { hackatimeProjects } from '#lib/server/hackatime.ts';

const DECISIONS = ['approved', 'changes'] as const;

type LinkRow = {
	link: string;
	time: string | null;
	processing: boolean;
	mine: boolean | null;
	owner: string | null;
};

async function byLink(lapseUrl: string, slackId: string | null, hackatimeId: number | null) {
	const links = lapseUrl.split(/[\s,]+/).filter(Boolean);
	const check = await checkLapses(links, { slackId, hackatimeId });
	return {
		reached: check.reached,
		seconds: check.seconds,
		links: (check.reached
			? check.lapses.map((l) => ({
					link: l.link,
					time: l.found ? formatTime(l.seconds) : null,
					processing: l.processing,
					mine: l.mine,
					owner: l.owner?.handle ?? null
				}))
			: links.map((link) => ({ link, time: null, processing: false, mine: null, owner: null }))) as LinkRow[]
	};
}

async function byProject(hackatimeId: number, names: string[], hackatimeToken: string | null) {
	const [check, coding] = await Promise.all([
		lapsesForProjects(hackatimeId, names),
		hackatimeProjects({ hackatimeToken }).catch(() => null)
	]);
	const codingOf = new Map(coding?.map((p) => [p.name, p.total_seconds]));
	const lapseOf = new Map(check.projects.map((p) => [p.name, p]));
	return {
		lapse: {
			reached: check.reached,
			seconds: check.seconds,
			links: check.projects.flatMap((p) =>
				p.lapses.map((l) => ({
					link: l.link,
					time: formatTime(l.seconds),
					processing: l.processing,
					mine: true,
					owner: l.owner?.handle ?? null
				}))
			) as LinkRow[]
		},
		projects: names.map((name) => {
			const p = lapseOf.get(name);
			const codingSeconds = codingOf.get(name);
			return {
				name,
				lapse: p ? formatTime(p.seconds) : null,
				count: p?.lapses.length ?? 0,
				hidden: p?.hidden ?? 0,
				coding: codingSeconds === undefined ? null : formatTime(codingSeconds)
			};
		})
	};
}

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
				hackatimeProjects: submissions.hackatimeProjects,
				hackatimeToken: users.hackatimeToken,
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
		rows.map(async ({ lapseUrl, hackatimeProjects: picked, hackatimeToken, hackatimeUserId, ...r }) => {
			const info = (airtable?.get(String(hackatimeUserId)) ?? null) as ReviewInfo | null;
			const bonuses = info?.extra.match(/^Bonuses: (.+)$/m)?.[1].split(',').map((b) => b.trim()) ?? [];
			const needed = neededSeconds(bonuses.length);
			const names = picked.split('\n').filter(Boolean);
			const [{ lapse, projects }, lapseId] = await Promise.all([
				names.length && hackatimeUserId
					? byProject(hackatimeUserId, names, hackatimeToken)
					: byLink(lapseUrl, r.slackId, hackatimeUserId).then((lapse) => ({ lapse, projects: [] })),
				hackatimeUserId ? lapseUserId(hackatimeUserId) : null
			]);
			return {
				...r,
				airtable: info,
				bonuses,
				hackatime: projects,
				lapseAdmin: lapseId ? `https://lapse.hackclub.com/admin/user/${lapseId}` : null,
				lapse: {
					reached: lapse.reached,
					links: lapse.links,
					total: formatTime(lapse.seconds),
					hours: Math.round((lapse.seconds / 3600) * 10) / 10,
					needed: formatTime(needed),
					short: lapse.reached && lapse.seconds < needed
				}
			};
		})
	);

	return {
		airtableFailed: airtable === null,
		reviewerSlackId: locals.user?.slackId ?? null,
		submissions: list
	};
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
		const hours = Number(form.get('hours'));
		const justification = String(form.get('justification') ?? '').trim().slice(0, 10_000);
		if (decision === 'approved' && (!Number.isFinite(hours) || hours <= 0 || !justification))
			return fail(400, { id, error: 'approving needs hours and a unified justification.' });

		if (decision === 'approved') {
			const [sub] = await db
				.select({ hackatimeUserId: users.hackatimeUserId })
				.from(submissions)
				.innerJoin(users, eq(users.id, submissions.userId))
				.where(eq(submissions.id, id))
				.limit(1);
			if (!sub) return fail(404, { id, error: 'that submission is gone.' });
			if (!sub.hackatimeUserId) return fail(400, { id, error: "they have no hackatime id, so there's no airtable row." });
			try {
				await upsertRecord({
					'Justification - Submitter Hackatime ID': String(sub.hackatimeUserId),
					'Optional - Override Hours Spent': hours,
					'Optional - Override Hours Spent Justification': justification
				});
			} catch (err) {
				console.error('could not save approval to airtable:', err);
				return fail(502, { id, error: "couldn't save hours to airtable, nothing changed. try again." });
			}
		}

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
