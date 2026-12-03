import { AIRTABLE_BASE_ID, AIRTABLE_TABLE, AIRTABLE_TOKEN } from '$app/env/private';

export const airtableReady = () => !!(AIRTABLE_TOKEN && AIRTABLE_BASE_ID);

const tableUrl = () =>
	`https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${encodeURIComponent(AIRTABLE_TABLE)}`;

async function request(url: string, body?: unknown) {
	const res = await fetch(url, {
		method: body ? 'POST' : 'GET',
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

export async function createRecord(fields: Record<string, string>): Promise<string> {
	return (await request(tableUrl(), { fields })).id;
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
