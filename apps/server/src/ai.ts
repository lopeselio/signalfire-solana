// Short structured writing from Claude: vetting notes, pitches, evidence summaries. The model never decides money,
// admission or a winner. Without credentials (ANTHROPIC_API_KEY or an `ant auth login` profile) every call returns
// plain template text, marked { model: 'template' }.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import * as z from 'zod/v4';

export const MODEL = 'claude-opus-5-5';
const disabled = process.env.AI === '0';
let client: Anthropic | null = null;
let off = false;
function getClient(): Anthropic | null {
  if (disabled || off) return null;
  if (!client) {
    try {
      client = new Anthropic();
    } catch {
      return null;
    }
  }
  return client;
}

export interface Written<T> { value: T; model: string; at: number }

/** One structured call. Any failure (no credentials, refusal, invalid output) falls back to `fallback`. */
export async function write<S extends z.ZodType>(schema: S, system: string, prompt: string, fallback: z.infer<S>, maxTokens = 2000): Promise<Written<z.infer<S>>> {
  const c = getClient();
  if (c) {
    try {
      const r = await c.beta.messages.parse({
        model: MODEL,
        max_tokens: maxTokens,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: betaZodOutputFormat(schema) },
        system,
        messages: [{ role: 'user', content: prompt }],
      });
      if (r.stop_reason !== 'refusal' && r.parsed_output) return { value: r.parsed_output as z.infer<S>, model: r.model, at: Date.now() };
      console.warn(`ai: no usable output (${r.stop_reason}); using the template`);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) console.warn('ai: no credentials; using templates');
      else if (e instanceof Anthropic.RateLimitError) console.warn('ai: rate limited; using the template');
      else if (e instanceof Anthropic.APIError) console.warn(`ai: API error ${e.status}; using the template`);
      else if (/authentication method/i.test(String((e as Error).message))) console.warn('ai: no credentials (ANTHROPIC_API_KEY or `ant auth login`); using templates for this run');
      else console.warn(`ai: ${(e as Error).message}; using the template`);
      // No credentials or rejected ones: stop trying for this run, and say so once.
      if (e instanceof Anthropic.AuthenticationError || /authentication method/i.test(String((e as Error).message))) off = true;
    }
  }
  return { value: fallback, model: 'template', at: Date.now() };
}

export const VettingNote = z.object({
  summary: z.string().describe('At most 40 words.'),
  strengths: z.array(z.string()),
  risks: z.array(z.string()),
  fit: z.number().int().min(1).max(5),
});

export const Pitch = z.object({ pitch: z.string().describe('At most 60 words: what the creator will make and where it runs.') });

export const EvidenceSummary = z.object({
  sentences: z.array(
    z.object({
      text: z.string(),
      kind: z.enum(['fact', 'inference']),
      cites: z.array(z.string()).describe('Evidence item ids this sentence rests on.'),
    }),
  ),
});
