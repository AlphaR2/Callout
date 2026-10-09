# The founder's brand kit and audio (carried over from tag `v7-final`)

Copied unchanged from `work/kit`, `work/logo`, `work/paper` and `work/sg` at `v7-final`. They are design templates with sample
content ("Ada Okafor", "Thursday Open"): a real show's facts replace the sample text (rule 3: no made-up facts on screen).

| File                                                                                                | What it is                                                | Where it is used now                                                                                              |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `kit/pass.svg`, `kit/email.svg`, `kit/wallet.svg`, `kit/printspec.svg`                              | boarding pass, its email, its wallet pass, the print spec | the pass image and email are drawn from the room by `apps/server/src/modules/mail/passcard.ts` and `passemail.ts` |
| `kit/cred-player.svg`, `cred-guest`, `cred-crew`, `cred-press`                                      | credentials by role (900×1200)                            | not wired: the rework has one kind of pass (a seat)                                                               |
| `kit/placard.svg`                                                                                   | the seat placard (print)                                  | not wired                                                                                                         |
| `kit/post.svg`, `kit/story.svg`                                                                     | "I'm in" share cards (1080×1350, 1080×1920)               | not wired                                                                                                         |
| `kit/thumb.svg`                                                                                     | the show's thumbnail (1280×720)                           | not wired                                                                                                         |
| `kit/stickers.svg`                                                                                  | the fight-word sticker sheet                              | not wired                                                                                                         |
| `kit/lock-*.svg`, `kit/icon.svg`                                                                    | logo lockups and the app icon                             | copied to `apps/web/public/brand/`                                                                                |
| `apps/web/public/brand/mark-symbol.svg`, `seal-symbol.svg`, `paper-sprite.svg`, `earnduel-mark.svg` | the mark, the seal, the Paper sprite                      | copied; the app draws the mark from `public/mark.svg`                                                             |
| `audio/voice.wav`                                                                                   | the voice sample V7 used to test voice ducking            | not used (the sound engine is synthesised: `packages/stage/src/sound.ts`)                                         |

V7 had no recorded sound files: its sound is synthesised in the browser (`work/v5/ed-sound7.js`), and that whole palette (15 cues,
3 beds, voice ducking, the sting budget, the limiter) is ported to `packages/stage/src/sound.ts`.
