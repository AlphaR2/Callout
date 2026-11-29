# Staging and testing with friends (Callout, 28 Nov 2026)

Staging is a full copy of Callout: its own server, database, video project and addresses, running the branch under
test (`rebrand_v1` today). Production never sees it. Every variable is in docs/DEPLOY.md, "Staging". This page is the
order to set it up in, the database choice, and a test script for three people.

## 1. Set it up (about an hour, most of it waiting for DNS)

1. **Database:** a preview branch on Neon or Supabase (section 2). Keep its connection string.
2. **Keys:** on your laptop, `pnpm --filter @earnduel/server keys:gen` for a new key set, and
   `openssl rand -base64 48` three times (room, auth and admin secrets). Never reuse production's.
3. **LiveKit Cloud:** a new project named `callout-staging`. Keep its URL, key and secret.
4. **Railway:** add the `staging` environment on branch `rebrand_v1` with the variables table from docs/DEPLOY.md,
   "Staging". Then add the custom domain `api.staging.<your domain>`.
5. **Vercel:** assign the domain `staging.<your domain>` to branch `rebrand_v1`, add the two Preview variables, and turn
   off the Vercel login for that domain.
6. **DNS:** add the two records Railway and Vercel show you, then wait for both certificates.
7. **LiveKit webhook:** `https://api.staging.<your domain>/v1/livekit/webhook`.
8. **Google (optional):** add the staging origin and redirect URI to the OAuth client. Email codes work without it.
9. **Check:** run the commands below, then open the site in a private window. The **Staging** badge should show and
   an email code should sign you in.

```bash
curl https://api.staging.<your domain>/v1/health
```

Expect `"stage":"staging"`, `"store":"postgres"` and `"signIn":{"email":true,…}`.

```bash
curl https://api.staging.<your domain>/v1/ready
```

Expect `"engine":"running"`.

After that, each push to `rebrand_v1` rebuilds staging.

## 2. The database: a preview branch, empty

Yes, a Neon or Supabase preview branch works. Two rules decide which kind.

**Rule 1: it must start empty, never as a copy of production's data.** If staging started on a copy of production's
data, the staging server would:

- resume production's rooms;
- run production's queued jobs, such as reminders, settlements and emails to real people when `RESEND_API_KEY` is set;
- hold real people's accounts on a test machine.

A "schema only" branch fails too. The tables exist but the migration record is empty, so the first migration stops on
tables that are already there. An empty database is right: the server builds every table itself at its first start
(migrations 0000 to 0029).

**Rule 2: use a session connection, never a transaction pooler.** The server holds a lock for as long as it runs, so
that only one server ever runs the rooms, and its job queue needs ordinary sessions.

### Neon

1. In the project, Branches → **New branch** named `staging`, from `main`.
2. On that branch, Databases → **New database** named `callout_staging`. This one is empty, even though the branch
   holds a copy of production's database beside it.
3. Connect → branch `staging`, database `callout_staging`, **Connection pooling off**. Remove
   `&channel_binding=require` and keep `?sslmode=require`. That string is `DATABASE_URL`.
4. Alternative: a separate free Neon project. Its default database is empty, so steps 1 and 2 are not needed.

**To start again with empty data:** stop the staging server, then drop and recreate `callout_staging` (or delete the
branch and repeat 1 to 3), then start the server.

### Supabase

1. Branches → **Create branch** named `staging` (branching is on paid plans and the branch is billed while it exists;
   check the current price). A Supabase branch starts without production's data. This repository has no
   `supabase/migrations` folder, so Supabase creates nothing in it: our server creates every table.
2. On the branch: Connect → **Session pooler** (port **5432**, `aws-…pooler.supabase.com`). Not the Transaction pooler
   on 6543, which breaks the lock and the job queue. The direct address `db.<ref>.supabase.co` answers on IPv6 only,
   unless you buy the IPv4 add-on.
3. Add `?sslmode=require` if the string has no `sslmode`. That is `DATABASE_URL`.

**To start again with empty data:** reset the branch (or delete and recreate it), then restart the server.

### Either way

- The staging database runs ahead of production as the branch adds migrations. Never point production at it.
- Staging's data is throwaway: test accounts, paper trades, test bouts.

## 3. Rehearse alone first (on your laptop, 20 minutes)

Do this the evening before, so the group test is spent on things only real people can show.

1. In `apps/web/.env.local`, set `CALLOUT_PREVIEW=0` so you see real data only.
2. Start the video server, then the app:

   ```bash
   livekit-server --dev --bind 127.0.0.1 --node-ip 127.0.0.1
   ```

   ```bash
   pnpm dev
   ```

3. Open three separate sessions:
   - Chrome;
   - a second Chrome profile, not just a tab (tabs share one sign-in);
   - Safari or Firefox.
4. Sign each in with a different email address. The codes are at `http://localhost:4000/dev/outbox`.
5. Run the script in section 4 with the three windows side by side. The camera and microphone work on `localhost`.

## 4. The group test: three people, about an hour

Roles: **Host** is you, with the admin login. **A** and **B** are friends, ideally one on an iPhone and one on
Android. A fourth device, or a signed-out private window, is the **Watcher**.

| #   | Who          | Do                                                                                 | Expect                                                                                           |
| --- | ------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | All          | Open `staging.<domain>`, sign in with an email code, pick a handle                 | Code arrives within a minute; Staging badge on every page                                        |
| 2   | All          | Follow the other two from their profiles                                           | Bell: "… followed you" (within 20 s)                                                             |
| 3   | A            | Trade → SOL: open a $100 long, watch it, close it                                  | Price moves live; balance and history change                                                     |
| 4   | A            | Open another trade, share it, send the link to B                                   | B opens it **without signing in**; chat apps show the preview image                              |
| 5   | Host         | `/admin` → give A the analyst badge                                                | A can now post calls                                                                             |
| 6   | A            | Calls → record a call in Chrome (or type the thesis), post it, share it            | B and Host see it in Calls; the `/c/…` link opens for anyone                                     |
| 7   | B            | Ask Zuby on Trade and in a Live chat: "what do you see", "price", "who is calling" | Answers about the coin on screen                                                                 |
| 8   | Host         | Bouts → new bout **in 5 minutes**, invite A and B                                  | Invites in both bells within 5 s; both accept                                                    |
| 9   | All          | When the bout opens: allow camera and microphone                                   | Everyone sees and hears everyone; mute works                                                     |
| 10  | Watcher      | Live                                                                               | The bout is listed; stage, board and chat show; **no** player camera                             |
| 11  | All, Watcher | Chat during the bout                                                               | Lines reach everyone at once; the signed-out Watcher can read but sending says "Sign in to chat" |
| 12  | A            | Send a link, a 141-character line, and two lines within 2 s                        | Each refused with its own message                                                                |
| 13  | All          | Trade during the rounds                                                            | Standings move; the round timer agrees on every device                                           |
| 14  | Host         | Mid-bout, redeploy the staging server on Railway                                   | Everyone reconnects; trades and timer survive                                                    |
| 15  | All          | Let the bout end                                                                   | Results; bell "bout over"; points on the leaderboard                                             |
| 16  | B            | Share the bout result                                                              | The `/b/…` link opens for anyone                                                                 |
| 17  | Host         | New bout in 5 minutes, invite A and B; nobody accepts                              | It is called off; the bell says why                                                              |
| 18  | B            | Block A, then reopen the chat                                                      | A's lines are gone                                                                               |

**When something fails, note:**

- the step number and the time;
- who, with which device and browser;
- a screenshot.

The time lets us find the matching lines in Railway's logs (staging environment → Deployments → View logs).

## 5. Known limits, so nobody reports them as bugs

- **Zuby** knows only his set phrases. Anything else gets his list of what he can do.
- **Recording a call** needs Chrome. Safari and Firefox can type the thesis.
- **Updates are polled:** invites take up to 5 s, the bell up to 20 s, other parts up to 30 s.
- **A blocked person's new lines** still show until you reopen the chat. Reporting or muting a single line is not
  built yet.
- **Live predictions (Panta)** are off on staging. They are parked, and they are real money.
- **Hosted broadcast** (Cloudflare Stream, R2 recordings) is off on staging. Bouts and Live work without it.
