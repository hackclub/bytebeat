import { fail, redirect } from '@sveltejs/kit';
import { and, desc, eq } from 'drizzle-orm';
import { authDetails, type AuthDetails } from '#lib/server/auth.ts';
import { airtableReady, createRecord, inAirtable, uploadAttachment } from '#lib/server/airtable.ts';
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
	githubUsername: null,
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

function isLapseLink(s: string) {
	if (!URL.canParse(s)) return false;
	const u = new URL(s);
	return (
		u.protocol === 'https:' &&
		u.hostname === 'lapse.hackclub.com' &&
		/^\/timelapse\/[\w-]+\/?$/.test(u.pathname)
	);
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

	return {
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

		const lapseLinks = [...new Set(values.lapseLinks.split(/[\s,]+/).filter(Boolean))];
		if (!lapseLinks.length) return invalid(FIELDS.lapseLinks);
		const notLapse = lapseLinks.find((l) => !isLapseLink(l));
		if (notLapse)
			return invalid(
				`"${notLapse.slice(0, 100)}" isn't a lapse timelapse link. they look like https://lapse.hackclub.com/timelapse/...`
			);

		if (!(screenshot instanceof File) || screenshot.size === 0)
			return invalid('add a screenshot of your project.');
		if (!screenshot.type.startsWith('image/')) return invalid('the screenshot must be an image.');
		if (screenshot.size > MAX_SCREENSHOT) return invalid('the screenshot must be under 5 MB.');

		const [track] = await db
			.select({ id: projects.id, title: projects.title })
			.from(projects)
			.where(and(eq(projects.id, values.projectId), eq(projects.userId, user.id)))
			.limit(1);
		if (!track) return invalid(FIELDS.projectId);

		const link = `${url.origin}/editor/${track.id}`;
		let recordId: string | null;
		try {
			recordId = await db.transaction(async (tx) => {
				await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update');
				const [already] = await tx
					.select({ id: submissions.id })
					.from(submissions)
					.where(eq(submissions.userId, user.id))
					.limit(1);
				if (already || (await inAirtable(hackatimeId, user.email))) return null;

				await tx.insert(submissions).values({
					userId: user.id,
					projectId: track.id,
					lapseUrl: lapseLinks.join(', '),
					description: values.description
				});
				return createRecord({
					'Code URL': link,
					'Playable URL': link,
					'How did you hear about this?': values.heardFrom,
					'What are we doing well?': values.doingWell,
					'How can we improve?': values.improve,
					'First Name': values.firstName,
					'Last Name': values.lastName,
					Email: user.email,
					Description: values.description,
					'GitHub Username': values.githubUsername,
					'Address (Line 1)': values.address1,
					'Address (Line 2)': values.address2,
					City: values.city,
					'State / Province': values.state,
					Country: values.country,
					'ZIP / Postal Code': values.zip,
					Birthday: values.birthday,
					'Justification - Submitter Hackatime ID': String(hackatimeId),
					'Justification - Lapse Links, comma-separated': lapseLinks.join(', '),
					'Justification - Specific Technical Features': values.features,
					'Justification - Additional Justification': [
						`Project name: ${track.title}`,
						user.slackId && `Slack ID: ${user.slackId}`,
						bonus.length && `Bonuses: ${bonus.join(', ')}`
					]
						.filter(Boolean)
						.join('\n')
				});
			});
		} catch (err) {
			console.error('submission failed:', err);
			return invalid(
				'saving failed on our side. try again in a minute, or ask us in the hack club slack.',
				500
			);
		}
		if (!recordId) return invalid('you already submitted! each person can submit once.', 409);

		try {
			await uploadAttachment(recordId, 'Screenshot', screenshot);
		} catch (err) {
			console.error(`screenshot upload failed for ${recordId}:`, err);
		}
		return { sent: true };
	}
};
