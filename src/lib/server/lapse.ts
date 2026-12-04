const API = 'https://api.lapse.hackclub.com/api';
const CACHE_MS = 10 * 60_000;
export const HOUR = 3600;

export type Lapse = {
	link: string;
	found: boolean;
	seconds: number;
	processing: boolean;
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
		const t = json.data.timelapse;
		lapse = {
			link,
			found: true,
			seconds: Math.round(Number(t.duration) || 0),
			processing: !t.playbackUrl,
			owner: {
				handle: String(t.owner?.handle ?? ''),
				slackId: t.owner?.slackId ?? null,
				hackatimeId: t.owner?.hackatimeId ?? null
			}
		};
	} else if (json?.error === 'NOT_FOUND') {
		lapse = { link, found: false, seconds: 0, processing: false, owner: null };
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

export const neededSeconds = (bonuses: number) => HOUR * (1 + bonuses);

export function formatTime(seconds: number) {
	const h = Math.floor(seconds / HOUR);
	const m = Math.floor((seconds % HOUR) / 60);
	if (!h) return `${m}m`;
	return m ? `${h}h ${m}m` : `${h}h`;
}
