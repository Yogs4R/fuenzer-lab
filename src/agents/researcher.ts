import type { LanguageModel } from 'ai';
import type { Progress } from '../core/progress.js';
import { crossrefVerifyTool, RefStore, type Reference } from '../tools/crossref.js';
import { openalexSearchTool, type OpenAlexWork } from '../tools/openalex.js';
import { LANG_NAME, RESEARCHER } from './prompts.js';
import { runAgent } from './run-agent.js';

export interface ResearchInput {
  topic: string;
  queriesEn: string[];
  queriesId: string[];
  fromYear: number;
  maxRefs: number;
  language: 'id' | 'en';
  existing: Reference[];
  mailto: string | null;
  openalexApiKey?: string;
}

export interface ResearchOutput {
  refs: Reference[];
  summary: string;
}

export async function research(
  model: LanguageModel,
  input: ResearchInput,
  progress: Progress,
): Promise<ResearchOutput> {
  progress.report('researcher', 'Searching OpenAlex…', 'start');
  const store = new RefStore(input.maxRefs + input.existing.length);
  store.refs.push(...input.existing);
  const seen = new Map<string, OpenAlexWork>();
  const target = input.existing.length + input.maxRefs;

  const tools = {
    openalex_search: openalexSearchTool({
      mailto: input.mailto,
      apiKey: input.openalexApiKey,
      defaultFromYear: input.fromYear,
      seen,
      onSearch: (q, n) => {
        progress.record({
          agent: 'researcher',
          type: 'tool',
          tool: 'openalex_search',
          detail: `${n} results: ${q}`,
        });
        progress.report('researcher', `Searched "${q}" (${n} results)`);
      },
    }),
    crossref_verify: crossrefVerifyTool({
      store,
      mailto: input.mailto,
      seen,
      onVerified: (count, max) => {
        progress.record({ agent: 'researcher', type: 'tool', tool: 'crossref_verify' });
        progress.report('researcher', `${count}/${max} references verified (Crossref)`);
      },
    }),
  };

  const prompt = [
    `Topic: ${input.topic}`,
    `Target: ${input.maxRefs} new verified references, published ${input.fromYear} or later.`,
    `Suggested English queries: ${input.queriesEn.join(' | ') || '(none)'}`,
    `Suggested Indonesian queries (lang "id"): ${input.queriesId.join(' | ') || '(none)'}`,
    input.existing.length
      ? `Already verified (do not verify again): ${input.existing.map((r) => `${r.key} (${r.doi})`).join(', ')}`
      : '',
    `Write the final summary in ${LANG_NAME[input.language]}.`,
  ]
    .filter(Boolean)
    .join('\n');

  const result = await runAgent({
    agent: 'researcher',
    model,
    system: RESEARCHER,
    prompt,
    tools,
    maxSteps: 20,
    progress,
  });
  progress.report('researcher', `Done: ${store.refs.length}/${target} verified references`, 'done');
  return { refs: store.refs, summary: result.text.trim() };
}
