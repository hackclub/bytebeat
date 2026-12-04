import { fail, redirect } from '@sveltejs/kit';
import { and, desc, eq } from 'drizzle-orm';
import { authDetails, type AuthDetails } from '#lib/server/auth.ts';
import {
	airtableReady,
	inAirtable,
	recordFor,
	upsertRecord,
	uploadAttachment
} from '#lib/server/airtable.ts';
import { dm, messages } from '#lib/server/slack.ts';
import { checkLapses, formatTime, isLapseLink, neededSeconds } from '#lib/server/lapse.ts';
import { db } from '#lib/server/db/index.ts';
import { projects, submissions, users } from '#lib/server/db/schema.ts';
import { listProjects } from '#lib/server/projects.ts';

const HERE = '/submit/individual';
const MAX_SCREENSHOT = 5 * 1024 * 1024;
const MAX_TEXT = 5000;

const FIELDS = {
	projectId: 'pick one of your saved tracks.',
	description: 'tell us what your project is about.',
	features: 'list the 2-3 unique features you added.',
	lapseLinks: 'paste the link to every timelapse you recorded.',
	firstName: 'enter your first name.',
	lastName: 'enter your last name.',
	birthday: 'enter your birthday.',
	address1: 'enter your street address.',
	address2: null,
	city: 'enter your city.',
	state: 'enter your state or province.',
	zip: 'enter your zip or postal code.',
	country: 'enter your country.',
	heardFrom: 'tell us how you heard about bytebeat.',
	doingWell: "tell us what we're doing well.",
	improve: 'tell us how we can improve.'
} as const;
type Field = keyof typeof FIELDS;

const FIELD_NAMES = Object.keys(FIELDS) as Field[];
const BONUSES = ['plot twist', 'tiny tune', 'smooth operator'];
const MAX_AGE = 18;
const TOO_OLD = "hey, you're out of hack club and can't submit. it's for people 18 and under.";

function ageOn(birthday: string, today = new Date()) {
	const [y, m, d] = birthday.split('-').map(Number);
	const had = today.getMonth() + 1 > m || (today.getMonth() + 1 === m && today.getDate() >= d);
	return today.getFullYear() - y - (had ? 0 : 1);
}
const AIRTABLE = {
	description: 'Description',
	features: 'Justification - Specific Technical Features',
	firstName: 'First Name',
	lastName: 'Last Name',
	birthday: 'Birthday',
	address1: 'Address (Line 1)',
	address2: 'Address (Line 2)',
	city: 'City',
	state: 'State / Province',
	zip: 'ZIP / Postal Code',
	country: 'Country',
	heardFrom: 'How did you hear about this?',
	doingWell: 'What are we doing well?',
	improve: 'How can we improve?'
} as const satisfies Partial<Record<Field, string>>;
const LAPSE_COLUMN = 'Justification - Lapse Links, comma-separated';
const NOTES_COLUMN = 'Justification - Additional Justification';

const canRedo = (statuses: string[]) =>
	statuses.length > 0 && statuses.every((s) => s === 'changes');

async function previousAnswers(hackatimeId: number) {
	const f = await recordFor(hackatimeId).catch((err) => {
		console.error('could not load previous answers:', err);
		return null;
	});
	if (!f) return null;
	const text = (k: string) => (typeof f[k] === 'string' ? (f[k] as string) : '');
	const values: Partial<Record<Field, string>> = Object.fromEntries(
		Object.entries(AIRTABLE).map(([k, col]) => [k, text(col)])
	);
	values.lapseLinks = text(LAPSE_COLUMN);
	values.projectId = text('Code URL').split('/editor/')[1] ?? '';
	const bonus = (text(NOTES_COLUMN).match(/^Bonuses: (.+)$/m)?.[1] ?? '')
		.split(',')
		.map((b) => b.trim())
		.filter((b) => BONUSES.includes(b));
	return { values, bonus };
}

function fromAuth(d: AuthDetails | null): Partial<Record<Field, string>> {
	if (!d) return {};
	return {
		...(d.firstName && d.lastName && { firstName: d.firstName, lastName: d.lastName }),
		...(d.birthday && { birthday: d.birthday }),
		...(d.address && {
			address1: d.address.line1,
			address2: d.address.line2,
			city: d.address.city,
			state: d.address.state,
			zip: d.address.zip,
			country: d.address.country
		})
	};
}

export const load = async ({ locals, cookies }) => {
	const user = locals.user;
	if (!user) redirect(302, `/auth/login?next=${HERE}`);
	if (!user.hackatimeToken) redirect(302, `/auth/hackatime?next=${HERE}`);

	const [mine, sent, details] = await Promise.all([
		listProjects(user.id),
		db
			.select({
				id: submissions.id,
				projectId: submissions.projectId,
				title: projects.title,
				status: submissions.status,
				createdAt: submissions.createdAt
			})
			.from(submissions)
			.innerJoin(projects, eq(projects.id, submissions.projectId))
			.where(eq(submissions.userId, user.id))
			.orderBy(desc(submissions.createdAt)),
		authDetails(cookies)
	]);
	const known = fromAuth(details);
	const redo = canRedo(sent.map((s) => s.status));

	return {
		redo,
		previous: redo && user.hackatimeUserId ? await previousAnswers(user.hackatimeUserId) : null,
		projects: mine,
		submissions: sent,
		bonuses: BONUSES,
		email: user.email,
		firstName: user.firstName ?? '',
		verified: user.verificationStatus === 'verified',
		open: airtableReady(),
		known: {
			name: known.firstName ? `${known.firstName} ${known.lastName}` : null,
			birthday: known.birthday ?? null,
			address: known.address1
				? [known.address1, known.address2, known.city, known.state, known.zip, known.country]
						.filter(Boolean)
						.join(', ')
				: null
		}
	};
};

export const actions = {
	default: async ({ locals, request, url, cookies }) => {
		const user = locals.user;
		if (!user) redirect(302, `/auth/login?next=${HERE}`);
		const hackatimeId = user.hackatimeUserId;
		if (!user.hackatimeToken || !hackatimeId) redirect(302, `/auth/hackatime?next=${HERE}`);

		const form = await request.formData();
		const values = Object.fromEntries(
			FIELD_NAMES.map((k) => [k, String(form.get(k) ?? '').trim().slice(0, MAX_TEXT)])
		) as Record<Field, string>;
		const bonus = form.getAll('bonus').map(String).filter((b) => BONUSES.includes(b));
		const screenshot = form.get('screenshot');
		const invalid = (error: string, status = 400) => fail(status, { error, values, bonus });

		if (!airtableReady()) return invalid("submissions aren't open yet.", 503);

		const known = fromAuth(await authDetails(cookies));
		Object.assign(values, known);
		for (const k of FIELD_NAMES)
			if (FIELDS[k] && !values[k] && !(k in known)) return invalid(FIELDS[k]);
		if (!/^\d{4}-\d{2}-\d{2}$/.test(values.birthday)) return invalid('enter your birthday.');
		const age = ageOn(values.birthday);
		if (age > MAX_AGE) return invalid(TOO_OLD, 403);
		if (age < 0) return invalid('that birthday is in the future. check it and try again.');

		const lapseLinks = [...new Set(values.lapseLinks.split(/[\s,]+/).filter(Boolean))];
		if (!lapseLinks.length) return invalid(FIELDS.lapseLinks);
		const notLapse = lapseLinks.find((l) => !isLapseLink(l));
		if (notLapse)
			return invalid(
				`"${notLapse.slice(0, 100)}" isn't a lapse timelapse link. they look like https://lapse.hackclub.com/timelapse/...`
			);
		if (lapseLinks.length > 20) return invalid("that's a lot of timelapses! send 20 or fewer.");

		const lapse = await checkLapses(lapseLinks, { slackId: user.slackId, hackatimeId });
		if (lapse.reached) {
			const missing = lapse.lapses.find((l) => !l.found);
			if (missing)
				return invalid(
					`couldn't find ${missing.link} on lapse. check the link, and make sure the timelapse is published.`
				);
			const notMine = lapse.lapses.find((l) => l.mine === false);
			if (notMine)
				return invalid(
					`${notMine.link} was recorded by someone else (@${notMine.owner?.handle}). only send your own timelapses.`
				);
			const processing = lapse.lapses.find((l) => l.processing);
			if (processing)
				return invalid(
					`${processing.link} is still processing on lapse. wait a few minutes, then submit again.`
				);
			const needed = neededSeconds(bonus.length);
			if (lapse.seconds < needed)
				return invalid(
					`your timelapses add up to ${formatTime(lapse.seconds)}, but you need at least ${formatTime(needed)}` +
						(bonus.length
							? ` (1 hour for your song, plus 1 hour for each bonus you picked).`
							: '. record some more with lapse, then add the new link.')
				);
		}

		const statuses = await db
			.select({ status: submissions.status })
			.from(submissions)
			.where(eq(submissions.userId, user.id));
		const newShot = screenshot instanceof File && screenshot.size > 0 ? screenshot : null;
		if (!newShot && !canRedo(statuses.map((s) => s.status)))
			return invalid('add a screenshot of your project.');
		if (newShot && !newShot.type.startsWith('image/'))
			return invalid('the screenshot must be an image.');
		if (newShot && newShot.size > MAX_SCREENSHOT)
			return invalid('the screenshot must be under 5 MB.');

		const [track] = await db
			.select({ id: projects.id, title: projects.title })
			.from(projects)
			.where(and(eq(projects.id, values.projectId), eq(projects.userId, user.id)))
			.limit(1);
		if (!track) return invalid(FIELDS.projectId);

		const link = `${url.origin}/editor/${track.id}`;
		let saved: { recordId: string; redo: boolean } | null;
		try {
			saved = await db.transaction(async (tx) => {
				await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update');
				const earlier = await tx
					.select({ status: submissions.status })
					.from(submissions)
					.where(eq(submissions.userId, user.id));
				const redo = canRedo(earlier.map((s) => s.status));
				if (earlier.length && !redo) return null;
				if (!redo && (await inAirtable(hackatimeId, user.email))) return null;

				await tx.insert(submissions).values({
					userId: user.id,
					projectId: track.id,
					lapseUrl: lapseLinks.join(', '),
					description: values.description
				});
				const recordId = await upsertRecord({
					...Object.fromEntries(Object.entries(AIRTABLE).map(([k, col]) => [col, values[k as Field]])),
					'Code URL': link,
					'Playable URL': link,
					Email: user.email,
					'Justification - Submitter Hackatime ID': String(hackatimeId),
					[LAPSE_COLUMN]: lapseLinks.join(', '),
					[NOTES_COLUMN]: [
						`Project name: ${track.title}`,
						user.slackId && `Slack ID: ${user.slackId}`,
						bonus.length && `Bonuses: ${bonus.join(', ')}`
					]
						.filter(Boolean)
						.join('\n')
				});
				return { recordId, redo };
			});
		} catch (err) {
			console.error('submission failed:', err);
			return invalid(
				'saving failed on our side. try again in a minute, or ask us in the hack club slack.',
				500
			);
		}
		if (!saved) return invalid('you already submitted! each person can submit once.', 409);

		if (newShot)
			try {
				await uploadAttachment(saved.recordId, 'Screenshot', newShot);
			} catch (err) {
				console.error(`screenshot upload failed for ${saved.recordId}:`, err);
			}
		await dm(
			user.slackId,
			saved.redo ? messages.resubmitted(track.title) : messages.submitted(track.title)
		);
		return { sent: true };
	}
};
