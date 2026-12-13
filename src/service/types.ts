export type ServiceName = 'pm2' | 'systemd';

/** Name of the service unit / pm2 process. One instance only: two Telegram pollers conflict. */
export const SERVICE = 'fuenzer-lab';

export interface InstallOptions {
  /** Absolute path of the Node binary that runs the gateway (process.execPath). */
  nodePath: string;
  /** Absolute path of dist/cli.js (a permanent install, never the npx cache). */
  cliPath: string;
  /** Start on boot. */
  boot: boolean;
  user: string;
  home: string;
}

export interface ServiceStatus {
  installed: boolean;
  running: boolean;
  pid?: number;
  memoryMB?: number;
  /** Seconds since the last start. */
  uptimeS?: number;
}

export interface ServiceBackend {
  name: ServiceName;
  /** null when usable, else a reason with the fix. */
  unavailable(): Promise<string | null>;
  install(o: InstallOptions): Promise<void>;
  status(): Promise<ServiceStatus>;
  logs(o: { follow: boolean; lines: number }): Promise<void>;
  restart(): Promise<void>;
  stop(): Promise<void>;
  uninstall(): Promise<void>;
}
