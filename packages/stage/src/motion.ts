// Every move is computed from its start time, so any frame can be drawn again exactly (the golden tests rely on it).
export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
/** cubic-bezier(0.16,1,0.3,1): the enter curve */
export const easeEnter = (t: number) => 1 - Math.pow(1 - clamp01(t), 4);
/** cubic-bezier(0.7,0,0.84,0): the exit curve */
export const easeExit = (t: number) => Math.pow(clamp01(t), 3);
/** cubic-bezier(0.2,0,0,1): moves between places */
export const easeStandard = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
/** cubic-bezier(0.34,1.56,0.64,1): a punch that overshoots a little */
export const easePunch = (t: number) => {
  const x = clamp01(t),
    c1 = 1.70158,
    c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** progress of a move that started at `from` and lasts `ms` */
export const since = (now: number, from: number, ms: number) => clamp01((now - from) / ms);
