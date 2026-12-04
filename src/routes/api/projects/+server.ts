import { error, json } from '@sveltejs/kit';
import {
	allowGuestSave,
	clubGuestId,
	createProject,
	validateProject
} from '#lib/server/projects.ts';

export const POST = async ({ locals, request, getClientAddress }) => {
	const forwarded = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
	if (!locals.user && !allowGuestSave(forwarded || getClientAddress()))
		error(429, 'too many saves from here, try again in a bit');
	const input = validateProject(await request.json().catch(() => null));
	const id = await createProject(locals.user?.id ?? (await clubGuestId()), input);
	return json({ id }, { status: 201 });
};
