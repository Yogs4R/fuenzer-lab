import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { Command } from 'commander';
import pc from 'picocolors';
import { ConfigSchema, type Config } from '../config/schema.js';
import { loadConfig, paths, saveConfig } from '../config/store.js';
import { closeState, getState } from '../core/state.js';

type Access = Config['access'];

/** Edit only the access block of config.json, so env overrides are not written into the file. */
async function updateAccess(fn: (a: Access) => void): Promise<Access> {
  const raw: Record<string, unknown> = existsSync(paths.config())
    ? JSON.parse(await readFile(paths.config(), 'utf8'))
    : {};
  const access = ConfigSchema.shape.access.parse(raw.access ?? {});
  fn(access);
  raw.access = ConfigSchema.shape.access.parse(access);
  await saveConfig(raw as Config);
  return raw.access as Access;
}

function checkId(id: string): string {
  if (!/^(telegram|discord|slack):\S+$/.test(id)) {
    throw new Error('Use platform:id, e.g. telegram:123456789 (send /whoami to the bot).');
  }
  return id;
}

const restart = () =>
  console.log(pc.dim('Restart the gateway to apply (Ctrl+C, then `fuenzer-lab gateway`).'));

export function registerAccess(program: Command): void {
  const access = program
    .command('access')
    .description('Who may create Labs: invite codes, admins, limits');

  access
    .command('invite')
    .description('Create an invite code that lets groups run /lab new')
    .option('-u, --uses <n>', 'how many Labs the code may create', '10')
    .option('-d, --days <n>', 'days until it expires', '14')
    .option('-l, --label <text>', 'note for yourself, e.g. "Kelas A"', '')
    .action((o: { uses: string; days: string; label: string }) => {
      const uses = Number(o.uses);
      const days = Number(o.days);
      if (!Number.isInteger(uses) || uses < 1 || !(days > 0)) {
        throw new Error('--uses must be a whole number ≥ 1 and --days > 0.');
      }
      const inv = getState().createInvite({ maxUses: uses, days, label: o.label });
      console.log(
        `${pc.green('✔')} ${pc.bold(inv.code)}  ${uses} Labs, until ${inv.expiresAt.slice(0, 10)}`,
      );
      console.log(`Students send: /lab new "Research title" ${inv.code}`);
      closeState();
    });

  access
    .command('list')
    .description('Show mode, admins, limits and invite codes')
    .action(async () => {
      const cfg = (await loadConfig()).access;
      const state = getState();
      const labs = state.listLabs().length;
      console.log(
        `Mode: ${pc.bold(cfg.mode)}   Labs: ${labs}/${cfg.maxLabs}   Runs per Lab per day: ${cfg.maxRunsPerLabPerDay}`,
      );
      console.log(
        `Admins: ${cfg.admins.join(', ') || pc.yellow('none (send /whoami to the bot, then `access admin add <id>`)')}`,
      );
      console.log(
        `Discord servers: ${cfg.discordGuilds.join(', ') || 'any (turn off "Public Bot" in the Developer Portal)'}`,
      );
      const invites = state.listInvites();
      if (!invites.length)
        console.log('Invites: none (create one with `fuenzer-lab access invite`)');
      const now = new Date().toISOString();
      for (const i of invites) {
        const status = i.revoked
          ? pc.red('revoked')
          : i.expiresAt < now
            ? pc.dim('expired')
            : i.uses >= i.maxUses
              ? pc.dim('used up')
              : pc.green('active');
        console.log(
          `  ${i.code}  ${i.uses}/${i.maxUses}  until ${i.expiresAt.slice(0, 10)}  ${status}  ${i.label}`,
        );
      }
      closeState();
    });

  access
    .command('revoke')
    .argument('<code>', 'invite code, e.g. FZI-ABC234')
    .description('Revoke an invite code (Labs created with it keep working)')
    .action((code: string) => {
      const ok = getState().revokeInvite(code);
      closeState();
      if (!ok) throw new Error(`No invite ${code}.`);
      console.log(`${pc.green('✔')} revoked`);
    });

  const admin = access.command('admin').description('Admins may create Labs and invites from chat');
  admin
    .command('add')
    .argument('<id>', 'platform:id from /whoami, e.g. telegram:123456789')
    .action(async (id: string) => {
      await updateAccess((a) => {
        if (!a.admins.includes(checkId(id))) a.admins.push(id);
      });
      console.log(`${pc.green('✔')} ${id} is an admin`);
      restart();
    });
  admin
    .command('remove')
    .argument('<id>')
    .action(async (id: string) => {
      await updateAccess((a) => {
        a.admins = a.admins.filter((x) => x !== id);
      });
      console.log(`${pc.green('✔')} ${id} removed`);
      restart();
    });

  const guild = access
    .command('guild')
    .description('Discord servers the bot may stay in (empty list: any)');
  guild
    .command('add')
    .argument(
      '<serverId>',
      'Discord server id (Server Settings → Widget, or Developer Mode → Copy ID)',
    )
    .action(async (id: string) => {
      await updateAccess((a) => {
        if (!a.discordGuilds.includes(id)) a.discordGuilds.push(id);
      });
      console.log(`${pc.green('✔')} server ${id} allowed`);
      restart();
    });
  guild
    .command('remove')
    .argument('<serverId>')
    .action(async (id: string) => {
      await updateAccess((a) => {
        a.discordGuilds = a.discordGuilds.filter((x) => x !== id);
      });
      console.log(`${pc.green('✔')} server ${id} removed`);
      restart();
    });

  access
    .command('set')
    .description('Change mode or limits')
    .option('--mode <mode>', 'invite (default) or open')
    .option('--max-labs <n>', 'maximum number of Labs on this instance')
    .option('--runs-per-day <n>', 'requests per Lab per day')
    .action(async (o: { mode?: string; maxLabs?: string; runsPerDay?: string }) => {
      const a = await updateAccess((a) => {
        if (o.mode) a.mode = o.mode as Access['mode'];
        if (o.maxLabs) a.maxLabs = Number(o.maxLabs);
        if (o.runsPerDay) a.maxRunsPerLabPerDay = Number(o.runsPerDay);
      });
      console.log(
        `${pc.green('✔')} mode ${a.mode}, max ${a.maxLabs} Labs, ${a.maxRunsPerLabPerDay} runs per Lab per day`,
      );
      restart();
    });
}
