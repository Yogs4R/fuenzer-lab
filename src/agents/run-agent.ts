import { generateText, isStepCount, type LanguageModel, type ToolSet } from 'ai';
import type { AgentName, Progress } from '../core/progress.js';

export interface AgentRun {
  agent: AgentName;
  model: LanguageModel;
  system: string;
  prompt: string;
  tools?: ToolSet;
  maxSteps: number;
  progress: Progress;
}

/** One agent = one AI SDK generateText loop with a step cap; every step goes to the trace. */
export async function runAgent({
  agent,
  model,
  system,
  prompt,
  tools,
  maxSteps,
  progress,
}: AgentRun) {
  const started = performance.now();
  const result = await generateText({
    model,
    system,
    prompt,
    tools,
    stopWhen: isStepCount(maxSteps),
    maxRetries: 2,
    onStepFinish: (step) => {
      progress.record({
        agent,
        type: 'step',
        inputTokens: step.usage.inputTokens ?? 0,
        outputTokens: step.usage.outputTokens ?? 0,
        detail: step.toolCalls.map((c) => c.toolName).join(',') || undefined,
      });
    },
  });
  progress.record({
    agent,
    type: 'step',
    ms: Math.round(performance.now() - started),
    detail: 'done',
  });
  return result;
}
