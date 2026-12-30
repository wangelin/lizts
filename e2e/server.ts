import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES: Record<string, string> = {
	'.html': 'text/html',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.json': 'application/json',
	'.webmanifest': 'application/manifest+json',
	'.woff2': 'font/woff2'
};

/** Visar build/ på samma sätt som GitHub Pages: under en mapp, och 404 för allt annat. */
export async function serve(base: string) {
	const root = fileURLToPath(new URL('../build', import.meta.url));
	const { version } = JSON.parse(await readFile(`${root}/_app/version.json`, 'utf8'));
	const state = { requests: [] as string[], delay: 0, version: version as string };

	const server = createServer(async (request, response) => {
		state.requests.push(request.url!);
		if (state.delay) await new Promise((done) => setTimeout(done, state.delay));
		let path = new URL(request.url!, 'http://x').pathname;
		if (path.startsWith(`${base}/`)) path = path.slice(base.length);
		else return void response.writeHead(404).end();
		if (path.endsWith('/')) path += 'index.html';
		try {
			let body: Buffer | string = await readFile(root + path);
			// En ny version är samma filer med ett annat versionsnummer, så testerna slipper bygga om.
			if (/\.(html|js|json)$/.test(path)) body = body.toString().replaceAll(version, state.version);
			response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
		} catch {
			response.writeHead(404).end();
		}
	});
	await new Promise<void>((done) => server.listen(0, 'localhost', done));

	return {
		url: `http://localhost:${(server.address() as AddressInfo).port}${base}/`,
		state,
		publish() {
			state.version = String(Number(state.version) + 1);
		},
		close() {
			server.closeAllConnections();
			server.close();
		}
	};
}
