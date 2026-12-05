const API = 'https://api.lapse.hackclub.com/api';
const CACHE_MS = 10 * 60_000;
export const HOUR = 3600;

export type Lapse = {
	link: string;
	found: boolean;
	seconds: number;
	processing: boolean;
	createdAt: Date | null;
	owner: { handle: string; slackId: string | null; hackatimeId: string | null } | null;
};

export function isLapseLink(s: string) {
	if (!URL.canParse(s)) return false;
	const u = new URL(s);
	return (
		u.protocol === 'https:' &&
		u.hostname === 'lapse.hackclub.com' &&
		/^\/timelapse\/[\w-]+\/?$/.test(u.pathname)
	);
}

function toLapse(t: any, link = `https://lapse.hackclub.com/timelapse/${t.id}`): Lapse {
	return {
		link,
		found: true,
		seconds: Math.round(Number(t.duration) || 0),
		processing: !t.playbackUrl,
		createdAt: t.createdAt ? new Date(Number(t.createdAt)) : null,
		owner: {
			handle: String(t.owner?.handle ?? ''),
			slackId: t.owner?.slackId ?? null,
			hackatimeId: t.owner?.hackatimeId ?? null
		}
	};
}

const cache = new Map<string, { at: number; lapse: Lapse }>();

async function fetchLapse(link: string): Promise<Lapse> {
	const hit = cache.get(link);
	if (hit && Date.now() - hit.at < CACHE_MS) return hit.lapse;

	const id = new URL(link).pathname.split('/')[2];
	const res = await fetch(`${API}/timelapse/query?id=${encodeURIComponent(id)}`, {
		signal: AbortSignal.timeout(10_000)
	});
	const json = await res.json().catch(() => null);
	let lapse: Lapse;
	if (json?.ok) {
		lapse = toLapse(json.data.timelapse, link);
	} else if (json?.error === 'NOT_FOUND') {
		lapse = { link, found: false, seconds: 0, processing: false, createdAt: null, owner: null };
	} else {
		throw new Error(`lapse failed (${res.status}): ${JSON.stringify(json)?.slice(0, 200)}`);
	}
	if (!lapse.processing) cache.set(link, { at: Date.now(), lapse });
	return lapse;
}

export type LapseCheck = {
	reached: boolean;
	lapses: (Lapse & { mine: boolean | null })[];
	seconds: number;
};

export async function checkLapses(
	links: string[],
	who: { slackId: string | null; hackatimeId: string | number | null }
): Promise<LapseCheck> {
	try {
		const lapses = (await Promise.all(links.map(fetchLapse))).map((l) => {
			const o = l.owner;
			if (!o || (!o.slackId && !o.hackatimeId)) return { ...l, mine: null };
			const mine =
				(!!o.slackId && o.slackId === who.slackId) ||
				(!!o.hackatimeId && who.hackatimeId != null && o.hackatimeId === String(who.hackatimeId));
			return { ...l, mine };
		});
		return { reached: true, lapses, seconds: lapses.reduce((n, l) => n + l.seconds, 0) };
	} catch (err) {
		console.error('could not check lapse:', err);
		return { reached: false, lapses: [], seconds: 0 };
	}
}

/**danke lapse for being so goated */

export type ProjectLapses = {
	name: string;
	lapses: Lapse[];
	hidden: number;
	seconds: number;
};
export type ProjectCheck = { reached: boolean; projects: ProjectLapses[]; seconds: number };

export async function lapsesForProjects(hackatimeId: number, names: string[]): Promise<ProjectCheck> {
	try {
		const projects = await Promise.all(
			names.map(async (name) => {
				const q = new URLSearchParams({ hackatimeUserId: String(hackatimeId), projectKey: name });
				const res = await fetch(`${API}/hackatime/timelapsesForProject?${q}`, {
					signal: AbortSignal.timeout(10_000)
				});
				const json = await res.json().catch(() => null);
				if (!json?.ok) throw new Error(`lapse failed (${res.status}): ${JSON.stringify(json)?.slice(0, 200)}`);
				const lapses: Lapse[] = json.data.timelapses.map((t: unknown) => toLapse(t));
				return {
					name,
					lapses,
					hidden: Math.max(0, Number(json.data.count) - lapses.length),
					seconds: lapses.reduce((n, l) => n + l.seconds, 0)
				};
			})
		);
		return { reached: true, projects, seconds: projects.reduce((n, p) => n + p.seconds, 0) };
	} catch (err) {
		console.error('could not check lapse:', err);
		return { reached: false, projects: [], seconds: 0 };
	}
}

const lapseIds = new Map<number, string>();

export async function lapseUserId(hackatimeId: number): Promise<string | null> {
	const hit = lapseIds.get(hackatimeId);
	if (hit) return hit;
	try {
		const res = await fetch(`${API}/user/query?hackatimeId=${hackatimeId}`, {
			signal: AbortSignal.timeout(10_000)
		});
		const id = (await res.json())?.data?.user?.id;
		if (typeof id !== 'string') return null;
		lapseIds.set(hackatimeId, id);
		return id;
	} catch (err) {
		console.error('could not look up lapse user:', err);
		return null;
	}
}

export const neededSeconds = (bonuses: number) => HOUR * (1 + bonuses);

export function formatTime(seconds: number) {
	const h = Math.floor(seconds / HOUR);
	const m = Math.floor((seconds % HOUR) / 60);
	if (!h) return `${m}m`;
	return m ? `${h}h ${m}m` : `${h}h`;
}
