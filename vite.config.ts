import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: { runes: true },
			adapter: adapter(),
			// Allt sker i webbläsaren, så hash-routing räcker och fungerar på vilken statisk server som helst.
			router: { type: 'hash' },
			// GitHub Pages ligger under /<repo>; sätts i .github/workflows/deploy.yml.
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}` }
		})
	]
});
