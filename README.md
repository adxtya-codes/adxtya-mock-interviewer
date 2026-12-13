# Practice Room · AI Mock Interviewer

While looking for jobs, I wanted to practice for the role on the posting, not a generic list of interview questions. I built Practice Room for people facing the same problem: paste a job description and an anonymized résumé, answer three role-specific questions one at a time, and leave with feedback and a short plan for what to practice next.

## Product thinking

**Problem.** After reading a posting, it can be hard to tell which questions to rehearse or whether your answer actually addresses the question. Generic lists leave the applicant to make that connection alone.

**Decision.** I chose three questions tied to the posting and the applicant’s own projects. I ruled out open-ended chat for the first version: a short session gives the applicant a clear finish and a concrete next step.

**What I’d measure.** In a small user test, I’d measure how many people go from “Start interview” to the review, and whether they can name one specific thing they’ll change afterward. I haven’t measured either yet.

**Tradeoff.** Three text questions make practice quick to repeat, but they don’t test how you sound aloud or how you handle an interviewer’s follow-ups. It’s practice, not a hiring verdict.

## Run it

Requires Node.js 22 and a [Gemini API key](https://aistudio.google.com/apikey).

```sh
npm ci
cp .env.example .env.local
# Set GEMINI_API_KEY in .env.local (never commit it)
npm run dev
```

Open `http://localhost:3000`. Choose **Load sample** for a fictional job and résumé. The optional `GEMINI_MODEL` variable overrides `gemini-3.5-flash-lite`. For Vercel, set `GEMINI_API_KEY` as a sensitive Production environment variable, then deploy or redeploy. Keep it server-only; don't prefix it with `NEXT_PUBLIC_`.

```sh
npm test
npm run typecheck
npm run build
```

## Three design decisions worth explaining

1. **Ground the questions, then show the evidence.** Gemini returns a job quote and a résumé quote with each question. The server checks that the quotes appear in the inputs, and the UI shows them under “Why this question?” That proves the quotes exist, not that the question is necessarily good. The model is told to ask about a skill transfer or a hypothetical scenario if the résumé doesn’t show a required skill.
2. **Give each step only the context it needs.** A Next.js App Router page manages the session in React state. Three server routes call Gemini's [OpenAI-compatible endpoint](https://ai.google.dev/gemini-api/docs/openai). Question generation gets both documents. Answer feedback gets only the current question and answer, and the overall review gets the three questions and validated feedback records. Zod checks data at route and model boundaries. There’s no account, database, or local storage.
3. **Keep the user’s place when the provider fails.** A request has a server deadline and distinct messages for quota, missing configuration, timeouts and unusable output. Retry preserves draft text or the last feedback. Capped inputs, capped output, and a best-effort in-memory per-IP limit reduce casual abuse. The limit is per warm instance, not a durable global quota; a high-traffic deployment would need a platform-wide rate limit and a dedicated Gemini project.

## How to talk about this

- **For product interviews:** “I chose a three-question session instead of chat so applicants would leave with something specific to work on. I'd test whether they finish and can name what they'll change in their next answer.”
- **For engineering interviews:** Walk through what each route receives. Try one intentionally vague answer, then show how the UI keeps that answer if feedback fails. Explain why quotes are checked in code and what quote validation can't prove.

## Privacy and limits

The live free-tier demo is for professional practice, ages 18 and up, in India and the United States. Use fictional or thoroughly anonymized inputs. This app does not log the prompts or save interviews in a database. It sends text to Gemini, whose [terms for unpaid services](https://ai.google.dev/gemini-api/terms) say Google may use and review inputs and outputs and that personal, sensitive or confidential information should not be submitted. The app blocks obvious emails, phone numbers, and links, but it can’t detect all identifying information. A refresh clears your session; the app does not control provider retention. AI feedback can be wrong even when an output passes the format checks.
