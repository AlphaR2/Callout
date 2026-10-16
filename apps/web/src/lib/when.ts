// A time as the person reading it lives it: their own zone, said plainly. Times come from the server in milliseconds.
export const whenText = (ms: number) =>
  new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(ms);

/** "in 20 min", "in 3 h", "in 2 days", "20 min ago" */
export function relative(ms: number, now = Date.now()) {
  const d = ms - now,
    a = Math.abs(d),
    m = Math.round(a / 60_000);
  const t = m < 60 ? `${Math.max(m, 1)} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
  return d >= 0 ? 'in ' + t : t + ' ago';
}

/** a `datetime-local` value (the person's own clock) as milliseconds, or null while it is empty or not a date */
export const fromLocalInput = (v: string) => {
  const t = new Date(v).getTime();
  return v && Number.isFinite(t) ? t : null;
};
/** milliseconds as a `datetime-local` value, rounded up to the next quarter hour, `hours` ahead */
export function localInputAhead(hours: number, now = Date.now()) {
  const t = new Date(Math.ceil((now + hours * 3600_000) / 900_000) * 900_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}`;
}
