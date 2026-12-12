/**
 * Dev-only: route Archil SDK traffic through an HTTPS proxy.
 *
 * The `disk` SDK sends control-plane and S3 requests through its own undici Agent, which
 * ignores HTTPS_PROXY. In sandboxes where a proxy injects credentials (for example Claude
 * Code cloud sessions), those requests then go out without the key and fail with 401.
 *
 *   NODE_USE_ENV_PROXY=1 node --import ./scripts/dev/proxy.mjs ...
 *
 * Not used by the published CLI. With a real ARCHIL_API_KEY on a normal machine, skip this.
 */
import { register } from 'node:module';

if (process.env.HTTPS_PROXY || process.env.https_proxy) {
  register('./proxy-hooks.mjs', import.meta.url);
}
