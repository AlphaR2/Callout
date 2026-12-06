// The admin API paths the web app's /api/admin proxy forwards, as patterns of what follows /v1/admin/. Anything else is
// refused there, so a new admin endpoint must be added here: test/admin-paths.test.ts checks that every admin path in the
// contract is matched, so the two cannot drift apart again.
/** forwarded with the admin's session (the httpOnly cookie becomes the Authorization header) */
export const ALLOWED = [
  /^(overview|providers|metrics|rooms|errors|audit|attention|stats|callouts|bouts|growth|engagement|cards|coins|coins\/ledger\.csv|bouts\.csv|people\.csv|season|boards\/recompute|duplicates)$/,
  /^rooms\/rm_[0-9a-z]{10,32}$/,
  /^rooms\/rm_[0-9a-z]{10,32}\/(end|evict|hide)$/,
  /^rooms\/rm_[0-9a-z]{10,32}\/passes\/ps_[0-9a-z]{8,32}\/resend$/,
  /^rooms\/rm_[0-9a-z]{10,32}\/broadcast\/stop$/,
  /^results(\/void)?$/,
  /^badges$/,
  /^reports$/,
  /^reports\/\d{1,9}\/resolve$/,
  /^(me|admins|admins\/change|passcode|people|grants|broadcasts)$/,
  /^people\/ed_[0-9a-z]{6,32}(\/(grants|limit|notes|email|coins|boards))?$/,
  /^calls\/call_[0-9A-Za-z_-]{6,32}\/market$/,
];
/** forwarded without a session (there is none yet): accepting an invite (its own token is the proof) */
export const PUBLIC = [/^invite\/accept$/];
