import { z } from 'zod';

export const QUESTION_COUNT = 3;
export const LIMITS = { job: 6500, resume: 6500, answer: 2500 } as const;
const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const item = text(5, 420);
const channel = z.enum(['Role knowledge', 'Project deep dive', 'Practical scenario']);
export const question = z.object({ category: channel, prompt: text(12, 450), jobEvidence: text(3, 200), resumeEvidence: text(3, 200) });
export const questions = z.object({ role: text(2, 100), questions: z.array(question).length(QUESTION_COUNT) });
export const feedback = z.object({
  alignment: z.enum(['Direct', 'Partial', 'Off topic']),
  takeaway: item, worked: z.array(item).max(2), improve: z.array(item).min(1).max(2),
  nextDraft: item,
});
export const report = z.object({ takeaway: item, keep: item, priorities: z.array(item).min(1).max(3), drill: item });
export const generationInput = z.object({ job: text(40, LIMITS.job), resume: text(40, LIMITS.resume), consent: z.literal(true) });
export const feedbackInput = z.object({ question, answer: text(8, LIMITS.answer) });
export const summaryInput = z.object({ turns: z.array(z.object({ question, feedback })).length(QUESTION_COUNT) });

export type Question = z.infer<typeof question>;
export type Questions = z.infer<typeof questions>;
export type Feedback = z.infer<typeof feedback>;
export type Report = z.infer<typeof report>;

export function hasContactInfo(value: string) {
  // A guardrail, not a guarantee. The user must still remove names and all other identifying details.
  return /[\w.+%-]+@[\w.-]+\.[a-z]{2,}|(?:https?:\/\/|www\.|linkedin\.com\/|github\.com\/)|(?<![\d.])(?:\+?\d[\s().-]*){9,14}\d(?!\d)/i.test(value);
}

export function evidenceMatches(source: string, quote: string) {
  const normalize = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  return normalize(source).includes(normalize(quote));
}
