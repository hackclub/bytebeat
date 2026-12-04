import { execSync } from 'node:child_process';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

function commit() {
	if (process.env.SOURCE_COMMIT) return process.env.SOURCE_COMMIT;
	try {
		return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
	} catch {
		return '';
	}
}

export default defineConfig({
	define: { __COMMIT__: JSON.stringify(commit()) },
	server: { port: 8008, strictPort: true },
	preview: { port: 8008, strictPort: true },
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			adapter: adapter(),
			csrf: { trustedOrigins: ['https://bytebeat.hackclub.com'] }
		})
	]
});
