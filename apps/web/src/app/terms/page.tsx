import type { Metadata } from 'next';
import { LegalPage } from '@/components/account/legal';

export const metadata: Metadata = { title: 'Terms' };

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <h2>Paper money</h2>
      <p>
        EarnDuel contests are played with paper money. There is nothing to deposit and nothing to withdraw, and no
        result is a promise of what would happen with real money. Nothing on EarnDuel is investment advice.
      </p>
      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or over.</li>
        <li>One account per person. Do not sign in for someone else or play two seats in one room.</li>
        <li>Your handle, name, bio and links must not pretend to be someone else or abuse anyone.</li>
      </ul>
      <h2>Contests</h2>
      <p>
        The host runs the show. Results come from the server’s record of each round. A result that came from breaking
        these rules can be removed.
      </p>
      <h2>Leaving</h2>
      <p>You can delete your account at any time in Settings.</p>
    </LegalPage>
  );
}
