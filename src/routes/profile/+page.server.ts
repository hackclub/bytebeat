import { redirect } from '@sveltejs/kit';
import { listProjects } from '#lib/server/projects.ts';

export const load = async ({ locals }) => {
	const u = locals.user;
	if (!u) redirect(302, '/auth/login?next=/profile');

	return {
		projects: await listProjects(u.id),
		account: {
			username: u.username,
			firstName: u.firstName,
			avatar: u.avatar,
			email: u.email,
			slackId: u.slackId,
			verificationStatus: u.verificationStatus,
			joined: u.createdAt.toISOString(),
			hackatimeLinked: !!u.hackatimeToken
		}
	};
};
