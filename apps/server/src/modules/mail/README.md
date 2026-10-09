# mail

Pass emails and the boarding-pass image.

## Files

- `resend.ts`: sending through Resend (modes: resend, outbox, off).
- `passcard.ts`, `passemail.ts`, `passfacts.ts`: the pass drawn from the room's facts (never made-up ones), as SVG/PNG and email.

## Depends on

`packages/contract`.

## Settings

`RESEND_API_KEY`, `ED_MAIL_FROM`, `ED_MAIL_OUTBOX`.

## Tests

`mail.test.ts`.

## Notes

A failed send is stored on the pass, not retried by the queue (it returns a status instead of throwing): see the plan, phase 2.
