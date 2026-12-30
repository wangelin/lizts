import { defineConfig } from '@playwright/test';

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'sv-SE' };

export default defineConfig({
	testDir: 'e2e',
	// Slutar inte på .test.ts, så att Vitest låter dem vara.
	testMatch: '*.e2e.ts',
	globalSetup: './e2e/build.ts',
	fullyParallel: true,
	// Fler samtidigt gör WebKit så segt att klick hinner ge upp.
	workers: process.env.CI ? 2 : 4,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['list'], ['github']] : 'list',
	use: { actionTimeout: 8000, trace: 'retain-on-failure' },
	projects: [
		// På egen dator räcker det med Edge, som redan finns i Windows.
		{ name: 'chromium', use: { ...phone, browserName: 'chromium', channel: process.env.CI ? undefined : 'msedge' } },
		// Alla webbläsare på iPhone bygger på WebKit.
		{ name: 'webkit', use: { ...phone, browserName: 'webkit' } }
	]
});
