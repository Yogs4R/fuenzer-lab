import { pm2Backend } from './pm2.js';
import { systemd } from './systemd.js';
import type { ServiceBackend, ServiceName } from './types.js';

export const BACKENDS: Record<ServiceName, ServiceBackend> = { pm2: pm2Backend, systemd };

export * from './types.js';
