import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';
import { version } from '$app/env';

// Sparar hela appen så att den öppnas direkt, även utan täckning i butiken.
const CACHE = `lizts-${version}`;
const scope = self.registration.scope;
const url = (path: string) => new URL(path.replace(/^\//, ''), scope).href;

self.addEventListener('install', (event) => {
	const files = [scope, ...[...immutable, ...assets].map(({ path }) => url(path))];
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(files)));
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((key) => key.startsWith('lizts-') && key !== CACHE).map((key) => caches.delete(key))
				)
			)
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
			.then((hit) => hit ?? fetch(request))
	);
});
