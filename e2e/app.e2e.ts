import { expect, test, type Phone } from './phone';

// Playwright kan bara styra service workers i Chromium.
test.skip(({ browserName }) => browserName !== 'chromium');
// Testerna ändrar servern, så de får inte köras samtidigt på samma.
test.describe.configure({ mode: 'serial' });

async function installed(phone: Phone) {
	await phone.page.evaluate(() => navigator.serviceWorker.ready);
	await phone.page.reload();
	await phone.page.waitForFunction(() => navigator.serviceWorker.controller);
}

const version = (phone: Phone) =>
	phone.page.evaluate(() => document.documentElement.outerHTML.match(/version: "(\d+)"/)![1]);
const comeBack = (phone: Phone) => phone.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const text = (phone: Phone) => phone.page.getByRole('textbox');

test('sidan fungerar utan nät, och delad text når aldrig servern', async ({ phone, context, server }) => {
	await installed(phone);
	if (server) server.state.requests.length = 0;
	await context.setOffline(true);
	await phone.page.goto(`${phone.url}?text=${encodeURIComponent('hemlig ost, kex')}`);
	await phone.shows(['Hemlig ost', 'Kex']);
	expect(phone.page.url()).not.toContain('?');
	await phone.page.reload();
	await phone.shows(['Hemlig ost', 'Kex']);
	expect(await phone.stored()).toHaveLength(1);
	await context.setOffline(false);
	if (server) expect(server.state.requests.filter((path) => path.includes('text='))).toEqual([]);
});

test('en ny version syns direkt men stör inte den som skriver', async ({ phone, server }) => {
	test.skip(!server);
	await installed(phone);
	server!.publish();
	await phone.page.reload();
	await expect(text(phone)).toBeVisible();
	expect(await version(phone)).toBe(server!.state.version);

	server!.publish();
	await comeBack(phone);
	await expect.poll(() => version(phone).catch(() => '')).toBe(server!.state.version);
	await expect(text(phone)).toBeVisible();

	const old = server!.state.version;
	server!.publish();
	await text(phone).fill('halvskrivet');
	await comeBack(phone);
	await phone.page.waitForTimeout(1500);
	await expect(text(phone)).toHaveValue('halvskrivet');
	expect(await version(phone)).toBe(old);
});

test('ett segt nät hindrar inte sidan från att öppnas', async ({ phone, server }) => {
	test.skip(!server);
	await installed(phone);
	server!.state.delay = 20_000;
	try {
		await phone.page.reload({ waitUntil: 'commit' });
		await expect(text(phone)).toBeVisible({ timeout: 5000 });
	} finally {
		server!.state.delay = 0;
	}
});
