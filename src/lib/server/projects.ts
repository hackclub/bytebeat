import { randomBytes } from 'node:crypto';
import { error } from '@sveltejs/kit';
import { desc, eq } from 'drizzle-orm';
import {
	MIN_DESCRIPTION,
	MODES,
	RATES,
	SHORT_DESCRIPTION_MESSAGE,
	UNNAMED_MESSAGE,
	isUnnamed
} from '#lib/bytebeat/constants.ts';
import { db } from './db/index.ts';
import { projects, users } from './db/schema.ts';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const MAX_CODE = 20_000;
const MAX_TITLE = 80;
export const MAX_DESCRIPTION = 1000;

export function newProjectId(length = 10) {
	const bytes = randomBytes(length);
	let id = '';
	for (const b of bytes) id += ALPHABET[b % ALPHABET.length];
	return id;
}

export type ProjectInput = {
	title: string;
	description: string;
	code: string;
	mode: string;
	sampleRate: number;
};

export function validateProject(body: unknown): ProjectInput {
	const b = (body ?? {}) as Record<string, unknown>;
	const title = String(b.title ?? '').trim().slice(0, MAX_TITLE);
	const description = String(b.description ?? '').trim().slice(0, MAX_DESCRIPTION);
	const code = String(b.code ?? '');
	const mode = String(b.mode ?? '');
	const sampleRate = Number(b.sampleRate);
	if (isUnnamed(title)) error(400, UNNAMED_MESSAGE);
	if (description.length < MIN_DESCRIPTION) error(400, SHORT_DESCRIPTION_MESSAGE);
	if (!code.trim()) error(400, 'code is empty');
	if (code.length > MAX_CODE) error(400, `code is longer than ${MAX_CODE} characters`);
	if (!(MODES as readonly string[]).includes(mode)) error(400, 'unknown mode');
	if (!(RATES as readonly number[]).includes(sampleRate)) error(400, 'unsupported sample rate');
	return { title, description, code, mode, sampleRate };
}

export async function getProject(id: string) {
	const [row] = await db
		.select({
			id: projects.id,
			userId: projects.userId,
			title: projects.title,
			description: projects.description,
			code: projects.code,
			mode: projects.mode,
			sampleRate: projects.sampleRate,
			updatedAt: projects.updatedAt,
			author: users.username,
			authorFirstName: users.firstName
		})
		.from(projects)
		.innerJoin(users, eq(users.id, projects.userId))
		.where(eq(projects.id, id))
		.limit(1);
	return row ?? null;
}

export function listProjects(userId: number) {
	return db
		.select({ id: projects.id, title: projects.title, updatedAt: projects.updatedAt })
		.from(projects)
		.where(eq(projects.userId, userId))
		.orderBy(desc(projects.updatedAt));
}

const GUEST_SUB = 'bytebeat:club-guest';
let guestId: number | null = null;

export async function clubGuestId() {
	if (guestId !== null) return guestId;
	const [row] = await db
		.insert(users)
		.values({ sub: GUEST_SUB, username: 'a club member' })
		.onConflictDoUpdate({ target: users.sub, set: { updatedAt: new Date() } })
		.returning({ id: users.id });
	return (guestId = row.id);
}

const HOUR = 3600_000;
const GUEST_SAVES_PER_HOUR = 200;
const guestSaves = new Map<string, number[]>();

export function allowGuestSave(address: string) {
	const now = Date.now();
	const recent = (guestSaves.get(address) ?? []).filter((t) => now - t < HOUR);
	if (recent.length >= GUEST_SAVES_PER_HOUR) return false;
	recent.push(now);
	guestSaves.set(address, recent);
	return true;
}

export async function createProject(userId: number, input: ProjectInput) {
	for (let attempt = 0; attempt < 5; attempt++) {
		const id = newProjectId();
		const rows = await db
			.insert(projects)
			.values({ id, userId, ...input })
			.onConflictDoNothing()
			.returning({ id: projects.id });
		if (rows.length) return rows[0].id;
	}
	error(500, 'could not create a project id');
}

export async function updateProject(id: string, input: ProjectInput) {
	await db
		.update(projects)
		.set({ ...input, updatedAt: new Date() })
		.where(eq(projects.id, id));
}
