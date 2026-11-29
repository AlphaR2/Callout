// A staging server (ED_STAGING, 28 Nov 2026): a full copy for testing with its own database. Its session cookie has its
// own name, so a browser signed in to production and to staging keeps the two apart, and its health says it is
// staging (the web app shows a small Staging badge). Production keeps `ed.session_token`.
import { describe, expect, test } from 'vitest';
import { person, withMail } from './seed';

describe('staging', () => {
  test('its own cookie name, signed-in requests work with it, and /v1/health says staging', async () => {
    const a = await withMail({ ED_STAGING: '1' });
    const ada = await person(a, 'ada@example.com', 'ada');
    expect(ada.h.cookie).toMatch(/(^|; )eds\.session_token=/);
    expect(ada.h.cookie).not.toMatch(/(^|; )ed\.session_token=/);
    expect((await a.call('GET', '/v1/me', undefined, null, ada.h)).status).toBe(200);
    expect((await a.call('GET', '/v1/health')).body.stage).toBe('staging');
    /* a production cookie name is not read on staging */
    const prodName = { ...ada.h, cookie: ada.h.cookie.replace(/(^|; )eds\./g, '$1ed.') };
    expect((await a.call('GET', '/v1/me', undefined, null, prodName)).status).toBe(401);
  });

  test('not staging: the usual cookie name', async () => {
    const a = await withMail();
    const bo = await person(a, 'bo@example.com', 'bobo');
    expect(bo.h.cookie).toMatch(/(^|; )ed\.session_token=/);
    expect((await a.call('GET', '/v1/health')).body.stage).not.toBe('staging');
  });
});
