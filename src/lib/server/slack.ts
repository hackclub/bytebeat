import { SLACK_BOT_TOKEN } from '$app/env/private';

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const quoted = (s: string) =>
	escape(s)
		.split('\n')
		.map((l) => `> ${l}`)
		.join('\n');

export const messages = {
	submitted: (title: string) =>
		`hey! your bytebeat project *${escape(title)}* was submitted :tada: you'll get a notification here when it's approved or needs changes.`,
	resubmitted: (title: string) =>
		`got your changes! your bytebeat project *${escape(title)}* was sent back for review. you'll get a notification here when it's approved or needs changes.`,
	approved: (title: string, note: string, email: string) =>
		`hey, your bytebeat project *${escape(title)}* was approved! here's what the reviewer had to say:\n${quoted(note)}\n\nyou should be receiving a grant on hcb to ${escape(email)}, go check it out!`,
	changes: (title: string, note: string, submitUrl: string) =>
		`hey, your bytebeat project *${escape(title)}* needs some changes before it can be approved. here's what the reviewer had to say:\n${quoted(note)}\n\nonce it's fixed, <${submitUrl}|submit it again here>. your links and answers are already filled in, so you only have to change what's needed.`
};

export async function dm(slackId: string | null, text: string): Promise<boolean> {
	if (!SLACK_BOT_TOKEN || !slackId) return false;
	try {
		const res = await fetch('https://slack.com/api/chat.postMessage', {
			method: 'POST',
			headers: {
				authorization: `Bearer ${SLACK_BOT_TOKEN}`,
				'content-type': 'application/json; charset=utf-8'
			},
			body: JSON.stringify({ channel: slackId, text, unfurl_links: false }),
			signal: AbortSignal.timeout(10_000)
		});
		const json = await res.json();
		if (!json.ok) console.error(`slack dm to ${slackId} failed:`, json.error);
		return !!json.ok;
	} catch (err) {
		console.error(`slack dm to ${slackId} failed:`, err);
		return false;
	}
}
