import { expect, test } from 'vitest';
import { scrubUrl } from '../src/lib/scrub';

test('an address in an error report carries no token', () => {
  expect(scrubUrl('https://earnduel.superteam.ng/pass/8KEu5FWvHZbKeGofE976ZlsacQLDvVAw')).toBe(
    'https://earnduel.superteam.ng/pass/[token]',
  );
  expect(scrubUrl('https://x.example/stage/rm_abcdefghij12?st=abc.def&o=https%3A%2F%2Fx')).toBe(
    'https://x.example/stage/rm_abcdefghij12?st=…&o=…',
  );
  expect(scrubUrl('/w/rm_abcdefghij12')).toBe('/w/rm_abcdefghij12');
  expect(scrubUrl(undefined)).toBe('');
});
