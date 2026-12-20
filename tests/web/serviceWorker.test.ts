import fs from 'fs';
import path from 'path';
import vm from 'vm';

/**
 * Runs public/sw.js against fake caches and a fake network, to check what the web app can open
 * offline. The real thing only runs in a browser.
 */

const ORIGIN = 'https://treino.example';
const SOURCE = fs.readFileSync(path.join(__dirname, '../../public/sw.js'), 'utf8');

type FakeResponse = { ok: boolean; body: string; clone(): FakeResponse; json(): Promise<unknown> };
type FakeRequest = { url: string; method: string; mode: string };

const response = (body: string, ok = true): FakeResponse => ({
  ok,
  body,
  clone: () => response(body, ok),
  json: async () => JSON.parse(body),
});
const keyOf = (request: string | FakeRequest) => new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;

function startWorker(site: Record<string, string>) {
  let online = true;
  const network: string[] = [];
  const stores = new Map<string, Map<string, FakeResponse>>();
  const listeners: Record<string, (event: unknown) => void> = {};

  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      put: async (request: string | FakeRequest, res: FakeResponse) => void store.set(keyOf(request), res),
      match: async (request: string | FakeRequest) => store.get(keyOf(request)),
      addAll: async (urls: string[]) => {
        for (const url of urls) store.set(keyOf(url), await fakeFetch(url));
      },
    };
  };
  async function fakeFetch(request: string | FakeRequest): Promise<FakeResponse> {
    const url = new URL(keyOf(request));
    network.push(url.pathname);
    if (!online) throw new TypeError('Failed to fetch');
    const body = site[url.pathname] ?? site['/']; // like the Vercel rewrite: unknown paths get index.html
    return response(body);
  }
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (request: string | FakeRequest) => {
      for (const store of stores.values()) {
        const hit = store.get(keyOf(request));
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const skipWaiting = jest.fn();
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] = fn),
    skipWaiting,
    clients: { claim: async () => undefined },
  };
  vm.runInNewContext(SOURCE, { self, caches, fetch: fakeFetch, URL, console });

  async function lifecycle(type: 'install' | 'activate') {
    let done: Promise<unknown> = Promise.resolve();
    listeners[type]({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  }
  /** What the page gets for a request, or undefined when the worker lets the browser handle it. */
  async function request(url: string, mode = 'no-cors'): Promise<string | undefined> {
    let answer: Promise<FakeResponse> | undefined;
    listeners.fetch({ request: { url: new URL(url, ORIGIN).href, method: 'GET', mode }, respondWith: (p: Promise<FakeResponse>) => (answer = p) });
    return answer && (await answer).body;
  }
  return {
    stores,
    network,
    skipWaiting,
    lifecycle,
    request,
    goOffline: () => (online = false),
    goOnline: () => (online = true),
  };
}

const SITE = {
  '/': '<html>v1</html>',
  '/precache.json': JSON.stringify(['/', '/_expo/static/js/web/entry-abc.js', '/_expo/static/js/web/settings-def.js', '/sql.wasm']),
  '/_expo/static/js/web/entry-abc.js': 'entry',
  '/_expo/static/js/web/settings-def.js': 'settings',
  '/sql.wasm': 'wasm',
};

describe('service worker (public/sw.js)', () => {
  test('on install saves every file in precache.json, so screens never opened still work offline', async () => {
    const sw = startWorker(SITE);
    await sw.lifecycle('install');
    sw.goOffline();

    expect(await sw.request('/_expo/static/js/web/settings-def.js')).toBe('settings');
    expect(await sw.request('/sql.wasm')).toBe('wasm');
  });

  test('offline, any route opens the saved app page', async () => {
    const sw = startWorker(SITE);
    await sw.lifecycle('install');
    sw.goOffline();
    expect(await sw.request('/history', 'navigate')).toBe('<html>v1</html>');
    expect(await sw.request('/workout/123', 'navigate')).toBe('<html>v1</html>');
  });

  test('online, pages come from the network, and the saved page is updated', async () => {
    const sw = startWorker(SITE);
    await sw.lifecycle('install');
    SITE['/'] = '<html>v2</html>';
    try {
      expect(await sw.request('/', 'navigate')).toBe('<html>v2</html>');
      sw.goOffline();
      expect(await sw.request('/ranks', 'navigate')).toBe('<html>v2</html>');
    } finally {
      SITE['/'] = '<html>v1</html>';
    }
  });

  test('hashed files under /_expo/static/ come from the saved copy without asking the network', async () => {
    const sw = startWorker(SITE);
    await sw.lifecycle('install');
    sw.network.length = 0;
    expect(await sw.request('/_expo/static/js/web/entry-abc.js')).toBe('entry');
    expect(sw.network).toEqual([]);
  });

  test('activating a new version drops the files of older ones', async () => {
    const sw = startWorker(SITE);
    sw.stores.set('treino-files-old', new Map());
    await sw.lifecycle('install');
    await sw.lifecycle('activate');
    expect([...sw.stores.keys()]).toEqual(['treino-files']);
  });

  test('a new version waits for the open app to close, so an open page keeps its own saved files', async () => {
    // Taking over at once would delete the old version's files while its page still needs them:
    // a screen not opened yet would ask for an old file the site no longer has.
    const sw = startWorker(SITE);
    await sw.lifecycle('install');
    expect(sw.skipWaiting).not.toHaveBeenCalled();
  });

  test('requests to other sites are left alone', async () => {
    const sw = startWorker(SITE);
    expect(await sw.request('https://other.example/x.js')).toBeUndefined();
  });
});
