// Resolve hook: when `disk` imports `undici`, hand it a shim whose Agent uses the proxy.
const SHIM = new URL('./undici-shim.mjs', import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (specifier === 'undici' && context.parentURL?.includes('/node_modules/disk/')) {
    return { url: SHIM, shortCircuit: true };
  }
  return next(specifier, context);
}
