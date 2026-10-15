/** A pass or watch link (or a bare token / room id) → where it goes in this app; null when it is neither. */
export function routeForLink(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  let path = v;
  try {
    path = new URL(v).pathname;
  } catch {
    /* not a full URL */
  }
  const pass = /\/pass\/([A-Za-z0-9_-]{22,64})/.exec(path);
  if (pass) return `/pass/${pass[1]}`;
  const watch = /\/w\/(rm_[0-9a-z]{10,32})/.exec(path);
  if (watch) return `/w/${watch[1]}`;
  if (/^rm_[0-9a-z]{10,32}$/.test(v)) return `/w/${v}`;
  if (/^[A-Za-z0-9_-]{22,64}$/.test(v)) return `/pass/${v}`;
  return null;
}
