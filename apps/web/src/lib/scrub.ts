// Nothing that works as a key may leave the browser in an error report: a pass link, a viewer's socket token and a stage
// capability travel in the address, and an error report carries the page's address and the addresses it called.
const SECRET_PARAMS = /([?&#](?:token|st|o|key|secret|code|state|signature|assertion|access_token)=)[^&#\s]*/gi;
/** a path segment that looks like a token (22 to 64 URL-safe characters); room ids (`rm_…`) are not secrets and stay */
const TOKEN_SEGMENT = /\/(?!rm_)[A-Za-z0-9_-]{22,64}(?=\/|\?|#|$)/g;

export const scrubUrl = (url: string | undefined): string =>
  (url ?? '').replace(SECRET_PARAMS, '$1…').replace(TOKEN_SEGMENT, '/[token]');
