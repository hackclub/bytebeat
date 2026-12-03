import { redirect } from '@sveltejs/kit';
import { NEXT_COOKIE, cookieOpts, safeNext } from '#lib/server/auth.ts';
import { HACKATIME, hackatimeAuthorizeUrl } from '#lib/server/hackatime.ts';

export const GET = ({ locals, cookies, url }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const next = safeNext(url.searchParams.get('next'));
	if (next !== '/') cookies.set(NEXT_COOKIE, next, { ...cookieOpts, maxAge: 60 * 10 });
	redirect(302, hackatimeAuthorizeUrl(cookies), { external: [HACKATIME] });
};
