import { evidenceMatches, generationInput, hasContactInfo, questions } from '../../../lib/contracts';
import { ask, Issue, route } from '../../../lib/server';

export const maxDuration = 30;
export const POST = route(generationInput, async ({ job, resume }, signal) => {
  if (hasContactInfo(job) || hasContactInfo(resume)) throw new Issue(400, 'CONTACT_INFO', 'Please remove emails, phone numbers, and links from the job description and résumé before sending.');
  const draft = await ask(questions, `You are a mock interviewer. Write exactly three short, distinct interview questions for this job and redacted résumé, in this order: Role knowledge, Project deep dive, Practical scenario. Each question must connect a concrete job requirement to a skill or experience explicitly stated in the résumé. If the résumé does not demonstrate the requirement, ask how their closest stated experience would transfer, or use an expressly hypothetical scenario. Do not imply experience they didn’t claim. Never ask how they have done an activity they did not explicitly describe; instead ask how they would approach it. Every question must authentically relate to both quoted phrases even if one phrase only provides a transferable skill. Put one exact continuous quote (3–200 characters, no ellipsis or extra punctuation) from the job in jobEvidence, and one from the résumé in resumeEvidence. Make the question tie to both quotes. If there is no role title, use a brief neutral topic.`, { job, resume }, signal);
  const categories = ['Role knowledge', 'Project deep dive', 'Practical scenario'];
  if (draft.questions.some((q, i) => q.category !== categories[i] || !evidenceMatches(job, q.jobEvidence) || !evidenceMatches(resume, q.resumeEvidence)) || new Set(draft.questions.map(q => q.prompt.toLowerCase())).size !== 3) {
    throw new Issue(502, 'BAD_OUTPUT', 'Gemini did not ground every question in both inputs. Try again.');
  }
  return draft;
});
