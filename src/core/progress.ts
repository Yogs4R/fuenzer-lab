import { EventEmitter } from 'node:events';

export type AgentName =
  'system' | 'orchestrator' | 'researcher' | 'analyst' | 'writer' | 'reviewer';

export interface ProgressEvent {
  agent: AgentName;
  text: string;
  kind: 'start' | 'update' | 'done' | 'error';
}

export const AGENT_ICON: Record<AgentName, string> = {
  system: '⚙️',
  orchestrator: '🧭',
  researcher: '🔎',
  analyst: '📊',
  writer: '📝',
  reviewer: '🧐',
};

export const AGENT_LABEL: Record<AgentName, string> = {
  system: 'Lab',
  orchestrator: 'Orchestrator',
  researcher: 'Researcher',
  analyst: 'Analyst',
  writer: 'Writer',
  reviewer: 'Reviewer',
};

export interface TraceEntry {
  t: string;
  agent: AgentName;
  type: 'step' | 'tool' | 'exec' | 'error';
  tool?: string;
  ms?: number;
  inputTokens?: number;
  outputTokens?: number;
  exitCode?: number;
  detail?: string;
}

/**
 * Progress events for channels (spinner in the CLI, message edits in chat) and the run trace
 * that is saved to runs/<runId>/trace.jsonl.
 */
export class Progress extends EventEmitter<{ event: [ProgressEvent] }> {
  readonly trace: TraceEntry[] = [];
  inputTokens = 0;
  outputTokens = 0;

  report(agent: AgentName, text: string, kind: ProgressEvent['kind'] = 'update'): void {
    this.emit('event', { agent, text, kind });
  }

  record(entry: Omit<TraceEntry, 't'>): void {
    this.trace.push({ t: new Date().toISOString(), ...entry });
    this.inputTokens += entry.inputTokens ?? 0;
    this.outputTokens += entry.outputTokens ?? 0;
  }
}
