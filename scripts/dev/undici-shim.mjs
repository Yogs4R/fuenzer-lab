import { createRequire } from 'node:module';

// Load the copy of undici that `disk` depends on.
const require = createRequire(new URL('../../node_modules/disk/package.json', import.meta.url));
const undici = await import(require.resolve('undici'));

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;

class ProxiedAgent extends undici.EnvHttpProxyAgent {
  constructor(opts = {}) {
    // EnvHttpProxyAgent honors NO_PROXY; HTTP/2 is not used through the tunnel.
    const { allowH2, connections, ...rest } = opts;
    super({ ...rest, httpsProxy: proxy });
  }
}

// Loading undici replaces the dispatcher that Node's global fetch uses, so other libraries
// (LLM providers) would stop using the proxy too. Point the global dispatcher back at it.
undici.setGlobalDispatcher(new undici.EnvHttpProxyAgent({ httpsProxy: proxy }));

export * from 'undici';
export const Agent = ProxiedAgent;
export const fetch = undici.fetch;
