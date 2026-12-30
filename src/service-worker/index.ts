import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';
import { version } from '$app/env';

// Sparar hela appen så att den öppnas direkt, även utan täckning i butiken.
const CACHE = `lizts-${version}`;
const scope = self.registration.scope;
const url = (path: string) => new URL(path.replace(/^\//, ''), scope).href;

self.addEventListener('install', (event) => {
	const files = [
		...immutable.map(({ path }) => url(path)),
		// GitHub Pages låter webbläsaren cacha i tio minuter. Utan reload kan den nya versionen
		// spara den gamla startsidan och fastna där.
		...[scope, ...assets.map(({ path }) => url(path))].map(
			(href) => new Request(href, { cache: 'reload' })
		)
	];
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(files))
			// Ta över direkt, så att en ny version syns nästa gång sidan laddas.
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			// Förra versionen sparas, eftersom sidor som redan är öppna kan behöva dess filer.
			.then((keys) => keys.filter((key) => key.startsWith('lizts-') && key !== CACHE).slice(0, -1))
			.then((old) => Promise.all(old.map((key) => caches.delete(key))))
	);
});

/** Senaste versionen av sidan om nätet svarar snabbt, annars den sparade. */
async function page() {
	const cached = await caches.open(CACHE).then((cache) => cache.match(scope));
	if (cached && !self.navigator.onLine) return cached;
	// Bara adressen till appen hämtas. Text som delats hit kommer in som ?text=... och ska aldrig
	// lämna telefonen.
	const fresh = fetch(scope, { cache: 'no-cache' }).then((response) =>
		response.ok || !cached ? response : cached
	);
	if (!cached) return fresh;
	const patience = new Promise<Response>((done) => setTimeout(done, 2000, cached));
	return Promise.race([fresh.catch(() => cached), patience]);
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
	if (request.mode === 'navigate') {
		event.respondWith(page());
		return;
	}
	event.respondWith(
		caches
			.open(CACHE)
			.then((cache) => cache.match(request))
			.then((hit) => hit ?? caches.match(request))
			.then((hit) => hit ?? fetch(request))
	);
});
