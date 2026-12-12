import type { LabDisk } from './archil.js';

export interface LabMemory {
  facts: string;
  decisions: string;
  recent: string[];
}

export interface ConversationLine {
  t: string;
  platform: string;
  user: string;
  text: string;
  intent?: string;
  runId?: string;
}

const RECENT_LINES = 20;

export async function readMemory(lab: LabDisk): Promise<LabMemory> {
  const [facts, decisions, conversation] = await Promise.all([
    lab.getText('memory/facts.md'),
    lab.getText('memory/decisions.md'),
    lab.getText('memory/conversation.jsonl'),
  ]);
  const recent = (conversation ?? '')
    .split('\n')
    .filter(Boolean)
    .slice(-RECENT_LINES)
    .map((line) => {
      try {
        const c = JSON.parse(line) as ConversationLine;
        return `[${c.t.slice(0, 16)}] ${c.user} (${c.platform}): ${c.text}`;
      } catch {
        return line;
      }
    });
  return { facts: facts ?? '', decisions: decisions ?? '', recent };
}

function mergeBullets(current: string, title: string, items: string[]): string {
  const existing = new Set(
    current
      .split('\n')
      .filter((l) => l.startsWith('- '))
      .map((l) => l.slice(2).trim().toLowerCase()),
  );
  const fresh = items.map((s) => s.trim()).filter((s) => s && !existing.has(s.toLowerCase()));
  if (fresh.length === 0) return current;
  const base = current.trim() ? current.trimEnd() : `# ${title}`;
  return `${base}\n${fresh.map((s) => `- ${s}`).join('\n')}\n`;
}

/** Append new facts/decisions as bullets (duplicates are skipped). */
export async function updateMemory(
  lab: LabDisk,
  updates: { facts?: string[]; decisions?: string[] },
): Promise<void> {
  const mem = await readMemory(lab);
  const writes: Promise<void>[] = [];
  if (updates.facts?.length) {
    writes.push(lab.putFile('memory/facts.md', mergeBullets(mem.facts, 'Facts', updates.facts)));
  }
  if (updates.decisions?.length) {
    writes.push(
      lab.putFile(
        'memory/decisions.md',
        mergeBullets(mem.decisions, 'Decisions', updates.decisions),
      ),
    );
  }
  await Promise.all(writes);
}

export async function logConversation(
  lab: LabDisk,
  line: Omit<ConversationLine, 't'>,
): Promise<void> {
  const entry: ConversationLine = { t: new Date().toISOString(), ...line };
  await lab.appendText('memory/conversation.jsonl', JSON.stringify(entry) + '\n');
}
