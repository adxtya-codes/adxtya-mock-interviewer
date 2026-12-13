'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { LIMITS, QUESTION_COUNT, feedback as feedbackSchema, questions as questionsSchema, report as reportSchema, type Feedback, type Questions, type Report } from '../lib/contracts';
import { SAMPLE_JOB, SAMPLE_RESUME } from '../lib/sample';

type Turn = { question: Questions['questions'][number]; answer: string; feedback: Feedback };
type Action = 'questions' | 'feedback' | 'summary';
type Failure = { action: Action; message: string; retryAt: number };
const pendingText = { questions: 'Writing your questions…', feedback: 'Reviewing your answer…', summary: 'Putting your practice notes together…' };

class RequestError extends Error {
  constructor(message: string, public retryAfter = 0) { super(message); }
}

async function request(action: Action, body: unknown) {
  const signal = AbortSignal.timeout(30_000);
  try {
    const response = await fetch(`/api/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    const data = await response.json().catch(() => null);
    if (signal.aborted) throw new RequestError('The request timed out. Your text is still here. Try again.');
    if (!response.ok) throw new RequestError(data?.message || 'The service couldn’t finish. Your text is still here. Try again.', Math.max(0, Number(response.headers.get('Retry-After')) || 0));
    return data;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(signal.aborted ? 'The request timed out. Your text is still here. Try again.' : 'Couldn’t connect. Check your connection and try again.');
  }
}

function Arrow() { return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="M3.5 10h12.8m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>; }
function Mark() { return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4 5.5h16v10H11l-4 4v-4H4v-10Z" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round"/><path d="M8 10.5h2m2 0h4" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round"/></svg>; }
function Dot() { return <span className="inline-block size-2 rounded-full bg-[#ffd178]" aria-hidden="true"/>; }
function Tag({ children }: { children: ReactNode }) { return <span className="kicker flex items-center gap-2"><Dot/>{children}</span>; }
function FeedbackPanel({ value }: { value: Feedback }) {
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center gap-3"><h3 className="text-lg font-semibold">Feedback</h3><span className="tag">{value.alignment}</span></div>
    <p>{value.takeaway}</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="subcard"><h4 className="font-semibold">What worked</h4>{value.worked.length ? <ul>{value.worked.map((s,i) => <li key={i}>{s}</li>)}</ul> : <p>Nothing specific to keep from this answer yet.</p>}</div>
      <div className="subcard"><h4 className="font-semibold">What to improve</h4><ul>{value.improve.map((s,i) => <li key={i}>{s}</li>)}</ul></div>
    </div>
    <div className="border-l-2 border-[#ffd178] pl-4"><h4 className="font-semibold">Structure for your next draft</h4><p className="mt-1">{value.nextDraft}</p></div>
  </div>;
}

export default function Home() {
  const [job, setJob] = useState('');
  const [resume, setResume] = useState('');
  const [consent, setConsent] = useState(false);
  const [session, setSession] = useState<Questions>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState('');
  const [currentFeedback, setCurrentFeedback] = useState<Turn>();
  const [summary, setSummary] = useState<Report>();
  const [pending, setPending] = useState<Action>();
  const [failure, setFailure] = useState<Failure>();
  const [seconds, setSeconds] = useState(0);
  const inFlight = useRef(false);
  const stageTitle = useRef<HTMLHeadingElement>(null);
  const stage = !session ? 0 : summary ? 2 : 1;
  const question = session?.questions[turns.length];

  useEffect(() => {
    if (!failure?.retryAt) return;
    const tick = () => setSeconds(Math.max(0, Math.ceil((failure.retryAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [failure]);
  useEffect(() => { if (session) stageTitle.current?.focus(); }, [stage, turns.length, currentFeedback, session]);

  function loadSample() { setJob(SAMPLE_JOB); setResume(SAMPLE_RESUME); setFailure(undefined); }
  function reset() {
    setSession(undefined); setTurns([]); setCurrentFeedback(undefined); setSummary(undefined); setAnswer(''); setFailure(undefined); setConsent(false);
    setJob(''); setResume('');
    requestAnimationFrame(() => document.getElementById('job')?.focus());
  }

  const canStart = job.trim().length >= 40 && resume.trim().length >= 40 && consent;
  const canAnswer = answer.trim().length >= 8;

  async function run(action: Action) {
    if (inFlight.current || (failure?.action === action && failure.retryAt > Date.now())) return;
    if ((action === 'questions' && !canStart) || (action === 'feedback' && (!question || !canAnswer)) || (action === 'summary' && !currentFeedback)) return;
    inFlight.current = true;
    setPending(action); setFailure(undefined);
    try {
      if (action === 'questions') {
        const result = questionsSchema.safeParse(await request(action, { job, resume, consent }));
        if (!result.success) throw new RequestError('The questions didn’t come back in a usable format. Try again.');
        setSession(result.data); setJob(''); setResume(''); setConsent(false);
      } else if (action === 'feedback' && question) {
        const result = feedbackSchema.safeParse(await request(action, { question, answer }));
        if (!result.success) throw new RequestError('The feedback didn’t come back in a usable format. Try again.');
        setCurrentFeedback({ question, answer, feedback: result.data });
      } else if (currentFeedback) {
        const reviews = [...turns, currentFeedback];
        const result = reportSchema.safeParse(await request(action, { turns: reviews.map(({ question, feedback }) => ({ question, feedback })) }));
        if (!result.success) throw new RequestError('The summary didn’t come back in a usable format. Try again.');
        setTurns(reviews); setCurrentFeedback(undefined); setAnswer(''); setSummary(result.data);
      }
    } catch (error) {
      const wait = error instanceof RequestError ? error.retryAfter : 0;
      setSeconds(wait);
      setFailure({ action, message: error instanceof RequestError ? error.message : 'Something went wrong. Try again.', retryAt: wait ? Date.now() + wait * 1000 : 0 });
    } finally { inFlight.current = false; setPending(undefined); }
  }

  const submit = (action: Action) => (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void run(action); };
  const activeRetry = (action: Action) => failure?.action === action && seconds > 0;
  const feedbackRetry = failure?.action === 'feedback';
  const stageName = ['Set up', 'Interview', 'Review'];
  const errorPanel = failure && <div role="alert" className="rounded-xl border border-[#873f41] bg-[#371f25] p-4 text-sm text-[#ffd9d8]">
    <p>{failure.message}</p>
    <button type="button" className="mt-2 rounded font-semibold underline underline-offset-4 disabled:opacity-55" disabled={seconds > 0 || (failure.action === 'questions' && !canStart) || (feedbackRetry && !canAnswer)} onClick={() => void run(failure.action)}>{seconds > 0 ? `Try again in ${seconds}s` : 'Try again'}</button>
  </div>;

  return <div className="mx-auto w-full max-w-[1100px] px-5 sm:px-9">
    <header className="flex h-[76px] items-center justify-between gap-4 border-b border-[#292c47]">
      <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl border border-[#494468] bg-[#272541] text-[#ffd178]"><Mark/></span><span className="text-lg font-semibold tracking-tight">Practice Room</span></div>
      <span className="tag header-tag">AI mock interviewer</span>
    </header>
    <main className="pb-12 pt-10 sm:pt-14">
      <div className="grid gap-7 md:grid-cols-[1fr_auto] md:items-end">
        <div><Tag>THE INTERVIEW LAB</Tag><h1 className="hero-title mt-3 max-w-[780px]">Rehearse for the <em className="whitespace-nowrap">real thing.</em></h1><p className="mt-3 max-w-[590px] text-base leading-relaxed text-[#c9c8e1] sm:text-lg">Practice three questions for a role you actually want, then see what to keep and what to fix.</p></div>
        <ol className="flex gap-2 pb-1 sm:gap-3" aria-label="Interview progress">{stageName.map((name,i) => <li key={name} aria-current={i === stage ? 'step' : undefined} className={`step ${i === stage ? 'active' : ''}`}><span>{i < stage ? '✓' : `0${i + 1}`}</span>{name}</li>)}</ol>
      </div>
      {!session ? <form className="panel mt-9 space-y-5" onSubmit={submit('questions')}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-2xl font-semibold tracking-tight">Set up your interview</h2><p className="mt-1 text-sm text-[#c2c1db]">Paste a job description and an anonymized résumé, or start with a fictional example.</p></div><button type="button" disabled={!!pending} className="btn-secondary" onClick={loadSample}>Load sample</button></div>
        <div className="grid gap-4 md:grid-cols-2">
          <div><label className="field-title" htmlFor="job"><span>01</span> Job description</label><textarea id="job" aria-describedby="privacy-note" value={job} disabled={!!pending} onChange={e => setJob(e.target.value)} maxLength={LIMITS.job} minLength={40} rows={7} required placeholder="Paste the role title, responsibilities, and requirements…"/><p className="counter">{job.length.toLocaleString('en-US')} / 6,500</p></div>
          <div><label className="field-title" htmlFor="resume"><span>02</span> Anonymized résumé</label><textarea id="resume" aria-describedby="privacy-note" value={resume} disabled={!!pending} onChange={e => setResume(e.target.value)} maxLength={LIMITS.resume} minLength={40} rows={7} required placeholder="Paste only relevant skills, projects, and experience…"/><p className="counter">{resume.length.toLocaleString('en-US')} / 6,500</p></div>
        </div>
        <div id="privacy-note" className="rounded-xl border border-[#393455] bg-[#25213c] px-4 py-3.5 text-sm leading-relaxed text-[#e0dbee]"><strong className="text-[#ffe3ab]">Keep it anonymous.</strong> The app sends text to Google Gemini. On the free tier, Google may use or review inputs and outputs to improve its products. Remove names, contact details, links and anything private from both inputs and your answers. <a className="underline underline-offset-4" href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Gemini terms</a></div>
        <label className="flex items-start gap-3 text-sm leading-relaxed text-[#efedf8]"><input className="mt-0.5 size-4 shrink-0 accent-[#ffd178]" type="checkbox" checked={consent} disabled={!!pending} onChange={e => setConsent(e.target.checked)} required/>I’m 18 or older, have removed personal and confidential details, and agree to send this text to Gemini.</label>
        {errorPanel}
        <div className="action-row"><button type="submit" disabled={!canStart || !!pending || activeRetry('questions')} className="btn-primary">{pending ? 'Generating questions…' : 'Start interview'}<Arrow/></button><span className="text-sm text-[#c2c1db]">3 questions <span className="mx-1.5 text-[#8a84af]">·</span> Text only <span className="mx-1.5 text-[#8a84af]">·</span> No sign-up <span className="mx-1.5 text-[#8a84af]">·</span> Demo: India and US</span></div>
      </form> : summary ? <section className="panel mt-9 space-y-5">
        <Tag>INTERVIEW COMPLETE <span aria-hidden="true">/</span> {session.role}</Tag>
        <h2 ref={stageTitle} tabIndex={-1} className="text-3xl font-semibold tracking-tight">Your practice review</h2>
        <p className="text-lg leading-relaxed">{summary.takeaway}</p>
        <div className="grid gap-4 sm:grid-cols-2"><div className="subcard"><h3 className="font-semibold">Keep doing this</h3><p>{summary.keep}</p></div><div className="subcard"><h3 className="font-semibold">Fix these first</h3><ol>{summary.priorities.map((item,i) => <li key={i}>{item}</li>)}</ol></div></div>
        <div className="rounded-xl border border-[#5b4b68] bg-[#29213a] p-4"><h3 className="font-semibold text-[#ffd178]">10-minute drill</h3><p className="mt-1">{summary.drill}</p></div>
        <div className="space-y-3"><h3 className="text-lg font-semibold">Revisit your answers</h3>{turns.map((t,i) => <details className="subcard" key={i}><summary className="flex cursor-pointer items-center justify-between gap-3"><span className="font-semibold">0{i + 1} · {t.question.category}</span><span className="tag">{t.feedback.alignment}</span></summary><div className="mt-4 space-y-4"><p className="font-semibold">{t.question.prompt}</p><p className="whitespace-pre-wrap break-words"><strong>Your answer: </strong>{t.answer}</p><FeedbackPanel value={t.feedback}/></div></details>)}</div>
        <button type="button" className="btn-secondary" onClick={reset}>Start a new interview <Arrow/></button>
      </section> : question ? <section className="panel mt-9 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><Tag>QUESTION {turns.length + 1} OF {QUESTION_COUNT}</Tag><span className="tag">{question.category}</span></div>
        <div className="flex gap-2" aria-hidden="true">{Array.from({length: QUESTION_COUNT}, (_,i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= turns.length ? 'bg-[#ffd178]' : 'bg-[#393653]'}`}/>)}</div>
        <h2 ref={stageTitle} tabIndex={-1} className="text-2xl font-semibold leading-tight sm:text-3xl">{question.prompt}</h2>
        <details className="rounded-xl border border-[#35334e] px-4 py-3 text-sm text-[#d3d0e5]"><summary className="cursor-pointer font-semibold text-[#eae5fa]">Why this question?</summary><p className="mt-3 break-words"><strong>From the job:</strong> “{question.jobEvidence}”</p><p className="mt-2 break-words"><strong>From the résumé:</strong> “{question.resumeEvidence}”</p></details>
        {currentFeedback ? <>
          <details className="text-sm text-[#c9c8e1]"><summary className="cursor-pointer font-semibold">Your answer</summary><p className="mt-2 whitespace-pre-wrap break-words">{currentFeedback.answer}</p></details>
          <FeedbackPanel value={currentFeedback.feedback}/>
          {errorPanel}
          <div className="action-row"><button type="button" className="btn-primary" disabled={!!pending || activeRetry('summary')} onClick={() => {
            if (turns.length + 1 === QUESTION_COUNT) { void run('summary'); return; }
            setTurns([...turns, currentFeedback]); setCurrentFeedback(undefined); setAnswer(''); setFailure(undefined);
          }}>{pending ? 'Generating review…' : turns.length + 1 === QUESTION_COUNT ? 'See overall review' : 'Next question'}<Arrow/></button></div>
        </> : <form className="space-y-4" onSubmit={submit('feedback')}>
          <div><label className="field-title" htmlFor="answer">Your answer</label><textarea id="answer" value={answer} disabled={!!pending} onChange={e => setAnswer(e.target.value)} maxLength={LIMITS.answer} minLength={8} rows={5} required placeholder="Use only examples you can back up, without names or private details."/><p className="counter">{answer.length.toLocaleString('en-US')} / 2,500</p></div>
          {errorPanel}<div className="action-row"><button type="submit" className="btn-primary" disabled={!canAnswer || !!pending || activeRetry('feedback')}>{pending ? 'Reviewing answer…' : 'Get feedback'}<Arrow/></button></div>
        </form>}
      </section> : null}
      <p className="sr-only" role="status">{pending ? pendingText[pending] : ''}</p>
      <footer className="flex flex-wrap justify-between gap-3 border-t border-[#2d2c45] pt-4 mt-6 text-sm text-[#cfcee5]"><span>AI-generated feedback. Use it as practice, not a verdict.</span><span>Session stays in this tab. Refreshing clears it.</span></footer>
    </main>
  </div>;
}
