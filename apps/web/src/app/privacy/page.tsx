import type { Metadata } from 'next';
import { LegalPage } from '@/components/account/legal';

export const metadata: Metadata = { title: 'Privacy' };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy">
      <h2>What we keep</h2>
      <ul>
        <li>Your email address, and your name and picture from Google if you sign in with Google.</li>
        <li>What you put on your profile: name, handle, bio, social user names, and your privacy and email choices.</li>
        <li>Your sessions: when you signed in, and the address and browser you signed in from.</li>
        <li>The rooms you host or play, and your results in them.</li>
        <li>
          The days you used EarnDuel signed in (only that a day happened, not what you did), and where you first came
          from: a tag in the link you arrived by, the site that sent you, or the member whose share link you used. We
          use them to see how people find us and whether they come back, as totals.
        </li>
      </ul>
      <h2>Who sees it</h2>
      <ul>
        <li>
          A public profile shows your profile and results to anyone. A private one shows only your handle and picture.
        </li>
        <li>During a contest, other traders never see your account. The host and the broadcast show the board.</li>
        <li>Your email address is never shown to anyone.</li>
      </ul>
      <h2>Email</h2>
      <p>
        We email you sign-in codes, and, if you leave them on, news about your rooms and results. Product news is off
        until you turn it on.
      </p>
      <h2>Your choices</h2>
      <p>
        In Settings you can change your profile and privacy, download everything we keep about you, and delete your
        account. Deleting removes your profile, sign-ins and sessions; your results stay on the boards of the rooms you
        played, no longer tied to you.
      </p>
      <h2>Counting visits</h2>
      <p>
        We count visits to our public pages as simple tallies for each day: which kind of page, and which link brought
        the visit. A tally names no one: no cookie, no address, no device. A browser that asks not to be tracked is not
        counted. The team sees these only as totals.
      </p>
      <h2>Cookies</h2>
      <p>One cookie keeps you signed in. It is not used for advertising or tracking.</p>
    </LegalPage>
  );
}
