import type { Metadata } from 'next';
import { SignInLink } from '@/components/account/sign-in-link';

export const metadata: Metadata = { title: 'Signing in', robots: { index: false, follow: false } };

/** The sign-in email's button: the code is in the #fragment, read by the page and never sent in a request line. */
export default function SignInLinkPage() {
  return <SignInLink />;
}
