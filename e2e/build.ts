import { execSync } from 'node:child_process';

/** Bygger sidan innan testerna körs. I Actions är den redan byggd, och det är just den som ska testas. */
export default function build() {
	if (process.env.CI || process.env.LIZTS_URL) return;
	execSync('npm run build', { env: { ...process.env, BASE_PATH: '/lizts' }, stdio: ['ignore', 'ignore', 'inherit'] });
}
