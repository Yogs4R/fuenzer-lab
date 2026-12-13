import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { LabMemory } from '../core/memory.js';
import type { Progress } from '../core/progress.js';
import { ORCHESTRATOR } from './prompts.js';

export const PlanSchema = z.object({
  intent: z.enum(['research', 'analyze', 'write', 'revise', 'ask-memory', 'full']),
  title: z.string().describe('Short report title in the report language'),
  topic: z.string().describe('Research topic / question in one sentence'),
  language: z.enum(['id', 'en']),
  needResearch: z.boolean(),
  needAnalysis: z.boolean(),
  needReport: z.boolean(),
  queriesEn: z.array(z.string()).max(4),
  queriesId: z.array(z.string()).max(3),
  fromYear: z
    .number()
    .int()
    .nullable()
    .describe('Earliest publication year, or null for the Lab default'),
  maxRefs: z.number().int().min(1).max(30).nullable(),
  analysisGoal: z.string().describe('What the Analyst should test or describe; empty if none'),
  writerInstructions: z
    .string()
    .describe('Extra instructions for the Writer (or the revision request)'),
  answer: z.string().describe('For ask-memory: the answer. Otherwise empty'),
  memoryFacts: z.array(z.string()),
  memoryDecisions: z.array(z.string()),
});

export type Plan = z.infer<typeof PlanSchema>;

export interface LabSnapshot {
  title: string;
  memory: LabMemory;
  dataFiles: string[];
  otherFiles: string[];
  refCount: number;
  hasStats: boolean;
  latestReport: string | null;
  defaultLanguage: 'id' | 'en';
}

function describe(s: LabSnapshot, message: string, user: string): string {
  return [
    `Lab: ${s.title}`,
    `Default report language: ${s.defaultLanguage}`,
    `Data files: ${s.dataFiles.join(', ') || '(none)'}`,
    `Other uploaded files: ${s.otherFiles.join(', ') || '(none)'}`,
    `Verified references: ${s.refCount}`,
    `Analysis results (stats.json): ${s.hasStats ? 'yes' : 'no'}`,
    `Latest report: ${s.latestReport ?? '(none)'}`,
    '',
    '## memory/facts.md',
    s.memory.facts.trim() || '(empty)',
    '',
    '## memory/decisions.md',
    s.memory.decisions.trim() || '(empty)',
    '',
    '## Recent conversation',
    s.memory.recent.join('\n') || '(none)',
    '',
    `## New message from ${user}`,
    message,
  ].join('\n');
}

export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no JSON object in model output');
  return JSON.parse(text.slice(start, end + 1));
}

/** Plan the run. Uses structured output, with a JSON-in-text fallback for weaker models. */
export async function plan(
  model: LanguageModel,
  snapshot: LabSnapshot,
  message: string,
  user: string,
  progress: Progress,
): Promise<Plan> {
  progress.report('orchestrator', 'Reading Lab memory and planning…', 'start');
  const prompt = describe(snapshot, message, user);
  let result: Plan;
  try {
    const r = await generateText({
      model,
      system: ORCHESTRATOR,
      prompt,
      output: Output.object({ schema: PlanSchema }),
      maxRetries: 2,
    });
    progress.record({
      agent: 'orchestrator',
      type: 'step',
      inputTokens: r.usage.inputTokens ?? 0,
      outputTokens: r.usage.outputTokens ?? 0,
    });
    result = r.output;
  } catch {
    const r = await generateText({
      model,
      system: `${ORCHESTRATOR}\n\nReply with only a JSON object with these keys: ${Object.keys(PlanSchema.shape).join(', ')}.`,
      prompt,
      maxRetries: 2,
    });
    progress.record({
      agent: 'orchestrator',
      type: 'step',
      inputTokens: r.usage.inputTokens ?? 0,
      outputTokens: r.usage.outputTokens ?? 0,
      detail: 'json-fallback',
    });
    result = PlanSchema.parse(extractJson(r.text));
  }

  // Guard rails the model cannot override.
  if (snapshot.dataFiles.length === 0) result.needAnalysis = false;
  if (result.intent === 'revise' && !snapshot.latestReport) {
    result.intent = 'write';
    result.needReport = true;
  }
  if (result.intent === 'ask-memory') {
    result.needResearch = result.needAnalysis = result.needReport = false;
  }
  if (result.needResearch && result.queriesEn.length + result.queriesId.length === 0) {
    result.queriesEn = [result.topic];
  }
  const steps = [
    result.needResearch && 'research',
    result.needAnalysis && 'analysis',
    result.needReport && 'report',
  ].filter(Boolean);
  progress.report(
    'orchestrator',
    `Plan: ${result.intent} → ${steps.join(' + ') || 'answer from memory'}`,
    'done',
  );
  return result;
}
