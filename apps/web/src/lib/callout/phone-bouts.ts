// Bouts and solo sessions on a phone (29 Nov 2026): off unless the server says so (ED_PHONE_BOUTS, read from /v1/me
// `can.phoneBouts`). The stylesheet shows Solo, New bout and Rematch on a phone only while <html> has `phone-bouts`.
let on = false;

export const phoneBouts = (): boolean => on;

export function setPhoneBouts(v: boolean): void {
  on = v;
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('phone-bouts', v);
}
