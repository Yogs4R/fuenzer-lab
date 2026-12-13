import type { Config } from '../config/schema.js';
import type { State } from './state.js';

export type AccessConfig = Config['access'];

export type CreateDecision =
  | { ok: true; invite: string | null }
  | { ok: false; reason: 'needInvite' | 'badInvite' | 'maxLabs' };

/**
 * Access rules for a self-hosted instance shared by several classes. Every Lab is an Archil disk
 * on the operator's account and every run spends the operator's LLM credit, so creating a Lab
 * needs an admin or an invite code, and runs are capped per Lab per day.
 */
export class Access {
  constructor(
    private cfg: AccessConfig,
    private state: State,
  ) {}

  isAdmin(platform: string, userId: string): boolean {
    return this.cfg.admins.includes(`${platform}:${userId}`);
  }

  /** Decide whether `/lab new` may create a Lab; redeems the invite when it does. */
  canCreate(platform: string, userId: string, invite: string | null): CreateDecision {
    if (this.state.listLabs().length >= this.cfg.maxLabs) return { ok: false, reason: 'maxLabs' };
    if (this.cfg.mode === 'open' || this.isAdmin(platform, userId))
      return { ok: true, invite: null };
    if (!invite) return { ok: false, reason: 'needInvite' };
    return this.state.redeemInvite(invite)
      ? { ok: true, invite }
      : { ok: false, reason: 'badInvite' };
  }

  /** Undo a redeemed invite when Lab creation fails. */
  refund(invite: string | null): void {
    if (invite) this.state.refundInvite(invite);
  }

  /** Today's date in the configured time zone, e.g. 2026-12-13. */
  today(now = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: this.cfg.timezone }).format(now);
  }

  /**
   * Count a run if the Lab is under its daily limit. Admins are neither limited nor counted,
   * so checking a group's Lab does not use up the group's requests. Labs are still capped
   * for admins (maxLabs), since that limit protects the Archil disk quota.
   */
  takeRun(labId: string, platform: string, userId: string, now = new Date()): boolean {
    if (this.isAdmin(platform, userId)) return true;
    const day = this.today(now);
    if (this.state.runsOn(labId, day) >= this.cfg.maxRunsPerLabPerDay) return false;
    this.state.addRun(labId, day);
    return true;
  }

  runsLeft(labId: string, now = new Date()): number {
    return Math.max(0, this.cfg.maxRunsPerLabPerDay - this.state.runsOn(labId, this.today(now)));
  }

  get limits() {
    return {
      maxLabs: this.cfg.maxLabs,
      maxRunsPerLabPerDay: this.cfg.maxRunsPerLabPerDay,
      graceMinutes: this.cfg.graceMinutes,
      mode: this.cfg.mode,
    };
  }
}
