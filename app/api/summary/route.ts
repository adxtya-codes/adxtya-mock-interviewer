import { report, summaryInput } from '../../../lib/contracts';
import { ask, route } from '../../../lib/server';

export const maxDuration = 30;
export const POST = route(summaryInput, ({ turns }, signal) => ask(report, `Summarize exactly three practice interview feedback records. Prioritize one to three concrete fixes supported by these reviews, name the strongest behavior to keep only if evidenced (otherwise say what to practice keeping), and offer one drill they can do in ten minutes. Don't invent experience, numbers, patterns, hiring verdicts or outcomes. When specific cite Q1/Q2/Q3 as applicable. Do not assume facts from the actual résumé or from any external information.`, { turns: turns.map((turn) => ({ question: turn.question.prompt, feedback: turn.feedback })) }, signal));
