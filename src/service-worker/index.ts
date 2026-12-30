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

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
	// Delad text kommer in som ?text=... . Sidan tas från cachen, så texten lämnar aldrig telefonen.
	const key = request.mode === 'navigate' ? scope : request;
	event.respondWith(
		caches
			.open(CACHE)
			.then((cache) => cache.match(key))
			.then((hit) => hit ?? caches.match(key))
			.then((hit) => hit ?? fetch(request))
	);
});
