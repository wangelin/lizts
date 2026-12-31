import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { serve } from './server';

type Server = Awaited<ReturnType<typeof serve>>;
type Shared = { text?: string; url?: string; files?: File[] };

/** En telefon med sidan öppen. Urklipp och delningsmeny är låtsade, så att testerna kan köras samtidigt. */
export class Phone {
	constructor(
		readonly page: Page,
		readonly url: string
	) {}

	button = (name: string) => this.page.getByRole('button', { name, exact: true });
	/** En sak på listan. */
	thing = (name: string) => this.page.locator('.strike').getByText(name, { exact: true });
	fold = (name: string) => this.page.locator('.fold', { hasText: name });
	says = (text: string) => expect(this.page.getByText(text, { exact: true })).toBeVisible();

	async home() {
		await this.page.goto(`${this.url}#/`);
		await expect(this.page.getByRole('textbox')).toBeVisible();
	}

	/** Öppnar en länk som från ett sms, alltså med en ny sidladdning. */
	async open(url: string) {
		await this.page.goto('about:blank');
		await this.page.goto(url);
	}

	async write(text: string) {
		await this.home();
		await this.page.getByRole('textbox').fill(text);
		await this.button('Gör en lista').click();
		await expect(this.page.locator('.sheet li').first()).toBeVisible();
	}

	/** Fäller ut det som sällan behövs. */
	openSettings = () => this.page.getByText('Inställningar', { exact: true }).click();

	setting = (name: string) => this.page.getByRole('checkbox', { name, exact: true });

	copy = (text: string) => this.page.evaluate((text) => navigator.clipboard.writeText(text), text);

	/** Som när en länk kopieras i Meddelanden: adressen ligger för sig, utan vanlig text. */
	copyLink = (url: string, text?: string) =>
		this.page.evaluate(
			([url, text]) => {
				const item = (type: string, value: string) => ({ types: [type], getType: async () => new Blob([value]) });
				const items = [...(text ? [item('text/plain', text)] : []), item('text/uri-list', url!)];
				Object.assign(navigator.clipboard, { read: async () => items, readText: async () => text ?? '' });
			},
			[url, text]
		);

	async paste(text: string) {
		await this.copy(text);
		await this.button('Klistra in').click();
	}

	/** Som Ctrl+V i det som har fokus. */
	pasteKey = (text: string) =>
		this.page.evaluate((text) => {
			const event = new Event('paste', { bubbles: true, cancelable: true });
			const clipboardData = new DataTransfer();
			clipboardData.setData('text/plain', text);
			Object.defineProperty(event, 'clipboardData', { value: clipboardData });
			(document.activeElement ?? document.body).dispatchEvent(event);
		}, text);

	async add(text: string, label = 'Lägg till på listan') {
		const field = this.page.getByRole('textbox', { name: label, exact: true });
		await field.fill(text);
		await field.press('Enter');
		await expect(field).toHaveValue('');
	}

	/** Trycker på en delningsknapp och ger det som skulle ha skickats. */
	async send(name: string) {
		await this.page.evaluate(() => delete (window as { shared?: Shared }).shared);
		await this.button(name).click();
		await this.page.waitForFunction(() => 'shared' in window);
		return this.page.evaluate(() => (window as { shared?: Shared }).shared!);
	}

	/** Raderna som de syns: rubriker med stora bokstäver och ✓ framför det som är avbockat. */
	rows = () =>
		this.page.locator('.sheet li, .sheet .heading').evaluateAll((rows) =>
			rows.map((row) => {
				const text = (selector: string) => row.querySelector(selector)?.textContent?.trim();
				const heading = text('.name');
				if (heading) return heading.toUpperCase();
				return [row.querySelector(':checked') && '✓', text('.number'), text('.strike')].filter(Boolean).join(' ');
			})
		);

	/** Försöker igen även om sidan just håller på att laddas. */
	shows = (rows: string[]) => expect(async () => expect(await this.rows()).toEqual(rows)).toPass({ timeout: 5000 });

	stored = () =>
		this.page.evaluate(
			() => JSON.parse(localStorage.lizts ?? '[]') as { title: string; items: { text: string; heading?: true; level?: 1 }[] }[]
		);

	/** Den nyaste listan som den är sparad, med > framför undergrupper. */
	order = async () =>
		(await this.stored())[0].items
			.map(({ text, heading, level }) => (level ? '>' : '') + (heading ? text.toUpperCase() : text))
			.join(' ');

	is = (order: string) => expect(async () => expect(await this.order()).toBe(order)).toPass({ timeout: 5000 });

	fits = async () => expect(await this.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function prepare(context: BrowserContext, errors: string[]) {
	context.on('weberror', (error) => errors.push(error.error().message));
	await context.addInitScript(() => {
		let clip = '';
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { readText: async () => clip, writeText: async (text: string) => void (clip = text) }
		});
		Object.defineProperty(navigator, 'share', {
			configurable: true,
			value: async (data: Shared) => void ((window as { shared?: Shared }).shared = { text: data.text, url: data.url })
		});
	});
}

export const test = base.extend<
	{ errors: string[]; phone: Phone; otherPhone: () => Promise<Phone> },
	{ server: Server | undefined; url: string }
>({
	server: [
		async ({}, use) => {
			// LIZTS_URL=https://wangelin.github.io/lizts/ npm run test:e2e testar den riktiga sidan i stället.
			if (process.env.LIZTS_URL) return use(undefined);
			const server = await serve(process.env.BASE_PATH ?? '/lizts');
			await use(server);
			server.close();
		},
		{ scope: 'worker' }
	],
	url: [async ({ server }, use) => use(server?.url ?? process.env.LIZTS_URL!), { scope: 'worker' }],
	errors: async ({}, use) => {
		const errors: string[] = [];
		await use(errors);
		expect(errors, 'fel i webbläsaren').toEqual([]);
	},
	phone: async ({ context, page, url, errors }, use) => {
		await prepare(context, errors);
		const phone = new Phone(page, url);
		await phone.home();
		await use(phone);
	},
	otherPhone: async ({ browser, contextOptions, url, errors }, use) => {
		const contexts: BrowserContext[] = [];
		await use(async () => {
			const context = await browser.newContext(contextOptions);
			contexts.push(context);
			await prepare(context, errors);
			const phone = new Phone(await context.newPage(), url);
			await phone.home();
			return phone;
		});
		for (const context of contexts) await context.close();
	}
});

export { expect };
