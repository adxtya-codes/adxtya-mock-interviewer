import { feedback, feedbackInput, hasContactInfo } from '../../../lib/contracts';
import { ask, Issue, route } from '../../../lib/server';

export const maxDuration = 30;
export const POST = route(feedbackInput, async ({ question, answer }, signal) => {
  if (hasContactInfo(answer)) throw new Issue(400, 'CONTACT_INFO', 'Remove emails, phone numbers, and links from your answer, then try again.');
  return ask(feedback, `Coach answers to mock interview questions. Evaluate only whether this answer addresses this exact question, with specificity and clear reasoning. Use alignment Direct for answers that address the whole prompt, Partial for relevant but incomplete answers, Off topic for unrelated or no substantive answers. In takeaway explain why. In worked mention only strengths visible in the answer and return [] if there are none. In improve name one or two gaps distinct from what already works. In nextDraft offer a brief structure they can fill in, using neutral bracketed placeholders for any new details (for example, Start by saying what you did, then add [specific check] and [actual result]). Write in the second person or as an instruction. Do not write a polished first-person account, infer anything from résumé evidence, or invent claims, metrics or experience. Do not infer seniority, hiring likelihood, or fit from demographics.`, { question: question.prompt, answer }, signal);
});
