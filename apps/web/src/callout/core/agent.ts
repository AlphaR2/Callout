/**
 * The Zuby chat controller: asking a question, the visible steps while Zuby works, the reply and its buttons,
 * saving an answer, the spoken greeting, and talking instead of typing.
 * (Prototype: "Agent: one thread for chat, news and approvals" in ui2.js: `renderMsg`'s handlers, `paintAgentHead`,
 * `agentEnter`, `ask`, the suggestion chips, `sr`, `micPaint`, the `#gMic` handler; plus the two messages Zuby
 * posts at start-up.)
 *
 * The messages themselves live in `THREAD` (core/thread). This module keeps what the prototype kept in the DOM:
 * the steps of an answer in progress, which messages have had a button pressed, and the composer.
 * Events: `thread` when the content of a message changed (a step, the reply), `agent` for everything else
 * (composer, microphone, Save, a used button). `shared/AgentView` renders from both, and from `post`.
 */
import type { BrainStep, ThreadMessage } from '../types/core';
import { GREET } from './assets';
import { Audio2, Voice, hush, say, setSpeechBusy } from './audio';
import { brain } from './brain';
import { emit, on } from './bus';
import { KR } from './forecast';
import { esc } from './format';
import { SET, ST } from './state';
import { THREAD, kSay, post } from './thread';
import { showing, toast } from './ui';
import { SEAMS } from '../seams';

/* ------------------------------------------------------------------ the thread */

/** One visible step of an answer in progress, e.g. "Reading BTC price". */
export interface AgentStep {
  /** What Zuby is doing. */
  label: string;
  /** False while it runs (shown as a running line), true once it is ticked off (shown as `✓ label`). */
  done: boolean;
}

const STEPS = new WeakMap<ThreadMessage, AgentStep[]>();
const USED = new WeakSet<ThreadMessage>();

/** The steps Zuby went through for this message, in order. Empty for a message that had none. */
export const stepsOf = (m: ThreadMessage): AgentStep[] => STEPS.get(m) || [];

/** Are this message's buttons still showing in the thread? False once one of them has been pressed. */
export const actionsOpen = (m: ThreadMessage): boolean => !!m.actions && !USED.has(m);

/**
 * Press button `i` under a thread message: the row of buttons goes away, then the button's action runs
 * (a button without one, like "Not now", only dismisses the row). Emits `agent`.
 */
export function runAction(m: ThreadMessage, i: number): void {
  const a = m.actions && m.actions[i];
  if (!a || USED.has(m)) return;
  USED.add(m);
  emit('agent');
  if (a.fn) a.fn();
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
/** The text of an HTML body as it reads on screen: line breaks for `<br>`, tags dropped, entities decoded. */
export const htmlText = (html: string): string =>
  html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k: string) => ENT[k]);

/** Has this message been saved to your Library? */
export const isSaved = (m: ThreadMessage): boolean => ST.saved.some((x) => x.m === m);

/**
 * Save a Zuby answer to You, Library ("Saved from Zuby"), or take it out again if it is already there.
 * The saved copy keeps the title, the body as plain text, the time and the pair that was on the chart.
 * A message with an empty body is not saved. Emits `agent` and `you`.
 */
export function saveMsg(m: ThreadMessage): void {
  const txt = htmlText(m.html || m.text || '').trim();
  if (!txt) return;
  if (isSaved(m)) {
    ST.saved = ST.saved.filter((x) => x.m !== m);
    emit('agent'); emit('you');
    return;
  }
  ST.saved.unshift({ m, title: m.title || '', txt, t: Date.now(), pair: ST.pair.s });
  toast('Saved to You · Library');
  emit('agent'); emit('you');
}

/** The line under Zuby's name: its record over the last 50 graded forecasts and yours against it. */
export const agentSub = (): string => {
  const r = KR.record();
  return `${r.pct}% right over ${r.n} forecasts · you ${KR.you.w}–${KR.you.l} against it`;
};

/** Zuby's last ten graded forecasts, oldest first: true for a hit. The strip in the panel header. */
export const agentStrip = (): boolean[] => KR.hist.slice(0, 10).reverse().map((h) => h.hit);

/** The suggestion chips under the thread. Tapping one asks it. */
export const CHIPS: string[] = ['How are my trades?', 'What do you see on BTC?', 'Who is calling ETH?', 'Explain the last 30 candles', 'Buy $100 of SOL'];

/* ------------------------------------------------------------------ the greeting */

let greeted = false;
/** The voice that plays Zuby's recorded greeting. Creating it touches no browser API. */
export const greetV: Voice = new Voice();

/**
 * The Zuby panel was opened: nothing is unread any more (`unread` event), the header and the thread repaint
 * (`agent`, `thread`), and the first time, when voices are on and audio is unlocked, Zuby says hello.
 */
export function agentEnter(): void {
  ST.unread = 0;
  emit('unread');
  emit('agent');
  emit('thread');
  if (!greeted && SET.voice && Audio2.unlocked) { greeted = true; greetV.load(GREET.src); greetV.play(0).catch(() => {}); }
}

/* ------------------------------------------------------------------ asking */

/**
 * Ask Zuby. Posts your message, adds Zuby's answer as a message with steps ("Working on it"), runs the brain
 * (each step shows for 380 ms, then does its side effect and is ticked off), then fills in the reply and its
 * buttons and speaks it. When the panel is closed the reply also counts as unread and shows as a toast.
 * Blank questions are ignored. Resolves when the reply is in.
 */
export async function ask(q: string): Promise<void> {
  q = q.trim();
  if (!q) return;
  hush();
  greetV.stop();
  MIC.text = '';
  emit('agent');
  post({ who: 'me', html: esc(q) });
  const m: ThreadMessage = { who: 'k', html: '<span class="mut">Working on it</span>', steps: true, id: THREAD.length, t: Date.now() };
  const steps: AgentStep[] = [];
  THREAD.push(m);
  STEPS.set(m, steps);
  emit('thread');
  const step: BrainStep = async (label, fn) => {
    const s: AgentStep = { label, done: false };
    steps.push(s);
    emit('thread');
    await new Promise<void>((r) => { setTimeout(r, 380); });
    if (fn) fn();
    s.done = true;
    emit('thread');
  };
  const R = SEAMS.zuby
    ? await SEAMS.zuby.ask(q, step)
    : await brain(q, step); /* with a server, it answers (seams.ts) */
  m.html = esc(R.say);
  if (R.actions) m.actions = R.actions;
  emit('thread');
  if (!showing('agent')) { ST.unread++; emit('unread'); toast(R.say); }
  say(R.say);
}

/* ------------------------------------------------------------------ the composer and the microphone */

/* the parts of the Web Speech recognition API the composer uses (not in every TypeScript DOM library) */
interface RecAlt { transcript: string }
interface RecResult { isFinal: boolean; [i: number]: RecAlt }
interface RecEvent { results: { length: number; [k: number]: RecResult } }
/** A speech recognition session, as much of it as the composer uses. */
export interface SpeechRec {
  lang: string;
  interimResults: boolean;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecCtor = new () => SpeechRec;

/** The composer at the bottom of the Zuby panel. */
export interface MicState {
  /** True while speech recognition is listening. */
  on: boolean;
  /** What is in the box: typed, or heard so far. */
  text: string;
  /** The box's placeholder: `Ask Zuby`, or `Listening` while the microphone is on. */
  placeholder: string;
}
/** The composer's state. Change it with `setInput`, `micStart`, `micStop`; each emits `agent`. */
export const MIC: MicState = { on: false, text: '', placeholder: 'Ask Zuby' };

/** The live speech recognition session, or null when the microphone is off (the prototype's global `sr`). */
export let sr: SpeechRec | null = null;

/** Set what is in the composer box (typing). Emits `agent`. */
export function setInput(text: string): void {
  MIC.text = text;
  emit('agent');
}

/** The icon on the round button: `x` while listening, `send` when there is text to send, otherwise `mic`. */
export const micIcon = (): 'x' | 'send' | 'mic' => (sr ? 'x' : MIC.text.trim() ? 'send' : 'mic');

/** Stop listening. What was heard is asked as soon as the recognition session ends. */
export function micStop(): void {
  if (sr) { try { sr.stop(); } catch (e) { /* already stopped */ } }
}

/**
 * Start listening. Words appear in the box as they are recognised; when the session ends, what was heard is asked.
 * Returns false (after a toast) when this browser has no speech recognition, so the caller can focus the box instead.
 */
export function micStart(): boolean {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }, SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SR) { toast('Voice input is not available here. Type instead.'); return false; }
  hush();
  const r = new SR();
  sr = r; MIC.on = true;
  r.lang = navigator.language || 'en-US';
  r.interimResults = true;
  let fin = '';
  MIC.placeholder = 'Listening';
  emit('agent');
  r.onresult = (e) => {
    let f = '', i = '';
    for (let k = 0; k < e.results.length; k++) { const x = e.results[k]; if (x.isFinal) f += x[0].transcript; else i += x[0].transcript; }
    fin = f;
    MIC.text = (f + i).trim();
    emit('agent');
  };
  r.onerror = (e) => { if (/not-allowed|service/.test(e.error)) toast('The microphone is blocked here. Type instead.'); };
  r.onend = () => {
    sr = null; MIC.on = false;
    MIC.placeholder = 'Ask Zuby';
    const q = (fin || MIC.text).trim();
    emit('agent');
    if (q) void ask(q);
  };
  try { r.start(); } catch (e) { sr = null; MIC.on = false; emit('agent'); }
  return true;
}

/**
 * The round button was pressed: stop listening if the microphone is on, send the text if there is some,
 * otherwise start listening. Returns true when the box should take the focus (no speech recognition here).
 */
export function micTap(): boolean {
  if (sr) { micStop(); return false; }
  if (MIC.text.trim()) { void ask(MIC.text); return false; }
  return !micStart();
}

/* ------------------------------------------------------------------ start */

let started = false;
/**
 * Start the Zuby chat: open and close of the panel (`zuby` event: `agentEnter()` on open, silence on close),
 * the "is the microphone busy" hook for core/audio, and Zuby's two opening messages (who it is, and its latest
 * graded forecast, back-dated to when it was graded), which leave one unread.
 * Needs core/forecast and core/thread initialised first.
 */
export function init(): void {
  if (started) return;
  started = true;
  on('zuby', (open) => { if (open) agentEnter(); else hush(); });
  setSpeechBusy(() => !!sr);
  kSay('', `I am your research assistant. I'm Zuby. I read every chart before you do and show you what I see, and I'm graded on it in public, so you can bet against me.<br><br>I share research, not advice. Ask me anything. Money only moves when you tap.`);
  const g = KR.hist[0];
  if (g) {
    const r = KR.record();
    const m = kSay(g.hit ? `I was right on ${g.pair.s}` : `I was wrong on ${g.pair.s}`, `My latest graded forecast: I saw ${g.pred >= 0 ? 'a rise' : 'a fall'} of ${Math.abs(g.pred).toFixed(2)}%, and it ${g.act >= 0 ? 'rose' : 'fell'} ${Math.abs(g.act).toFixed(2)}%. That puts me at ${r.pct}% over ${r.n} forecasts.`);
    m.t = g.at;
  }
  ST.unread = 1;
  emit('unread');
}
