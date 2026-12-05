import { AIRTABLE_BASE_ID, AIRTABLE_TABLE, AIRTABLE_TOKEN } from '$app/env/private';

export const airtableReady = () => !!(AIRTABLE_TOKEN && AIRTABLE_BASE_ID);

const tableUrl = () =>
	`https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${encodeURIComponent(AIRTABLE_TABLE)}`;

async function request(url: string, body?: unknown, method = body ? 'POST' : 'GET') {
	const res = await fetch(url, {
		method,
		headers: { authorization: `Bearer ${AIRTABLE_TOKEN}`, 'content-type': 'application/json' },
		body: body ? JSON.stringify(body) : undefined,
		signal: AbortSignal.timeout(20_000)
	});
	if (!res.ok) throw new Error(`airtable failed (${res.status}): ${await res.text()}`);
	return res.json();
}

const quote = (s: string) => `'${s.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

export async function inAirtable(hackatimeId: number, email: string): Promise<boolean> {
	const checks = [`{Justification - Submitter Hackatime ID} = ${quote(String(hackatimeId))}`];
	if (email) checks.push(`LOWER({Email}) = ${quote(email.toLowerCase())}`);
	const q = new URLSearchParams({
		filterByFormula: `OR(${checks.join(', ')})`,
		maxRecords: '1',
		'fields[]': 'Email'
	});
	return (await request(`${tableUrl()}?${q}`)).records.length > 0;
}

const PERSON = 'Justification - Submitter Hackatime ID';

export async function recordFor(hackatimeId: number): Promise<Record<string, unknown> | null> {
	const q = new URLSearchParams({
		filterByFormula: `{${PERSON}} = ${quote(String(hackatimeId))}`,
		maxRecords: '1'
	});
	return (await request(`${tableUrl()}?${q}`)).records[0]?.fields ?? null;
}

export async function upsertRecord(fields: Record<string, string | number>): Promise<string> {
	const body = { performUpsert: { fieldsToMergeOn: [PERSON] }, records: [{ fields }] };
	return (await request(tableUrl(), body, 'PATCH')).records[0].id;
}

export type ReviewInfo = { features: string; extra: string; screenshot: string | null };

export async function reviewInfo(): Promise<Map<string, ReviewInfo>> {
	const found = new Map<string, ReviewInfo>();
	let offset = '';
	do {
		const q = new URLSearchParams({ pageSize: '100' });
		for (const f of [PERSON, 'Justification - Specific Technical Features', 'Justification - Additional Justification', 'Screenshot'])
			q.append('fields[]', f);
		if (offset) q.set('offset', offset);
		const page = await request(`${tableUrl()}?${q}`);
		for (const r of page.records) {
			const f = r.fields;
			if (!f[PERSON]) continue;
			const shots = f.Screenshot ?? [];
			found.set(f[PERSON], {
				features: f['Justification - Specific Technical Features'] ?? '',
				extra: f['Justification - Additional Justification'] ?? '',
				screenshot: shots.at(-1)?.thumbnails?.large?.url ?? shots.at(-1)?.url ?? null
			});
		}
		offset = page.offset ?? '';
	} while (offset);
	return found;
}

export async function uploadAttachment(recordId: string, field: string, file: File) {
	await request(
		`https://content.airtable.com/v0/${AIRTABLE_BASE_ID}/${recordId}/${encodeURIComponent(field)}/uploadAttachment`,
		{
			contentType: file.type,
			filename: file.name,
			file: Buffer.from(await file.arrayBuffer()).toString('base64')
		}
	);
}
