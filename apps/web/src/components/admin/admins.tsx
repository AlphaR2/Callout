'use client';
// The admins (super admins only): the super admin from the server settings, and everyone added. Invite one by email (the
// link is shown once to copy, and emailed when email is set up); make them super or admin; disable or enable them; reset
// their passcode (a new link; the old passcode stops working); end their sessions; remove them. Every change asks first
// where it takes something away, and lands in the audit list. Also "My account": who is signed in, and changing one's own
// passcode.
import { useState } from 'react';
import type { AdminAccountRow, AdminRole } from '@earnduel/contract';
import { ADMIN_PASSCODE_MIN } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { CopyField } from '@/components/ui/copy-field';
import { TextField } from '@/components/ui/field';
import { Card, Notice, Pill, Skeleton } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import { adminSession } from '@/lib/admin-session';
import {
  useAdminAccountChangeMutation,
  useAdminAccountsQuery,
  useAdminInviteMutation,
  useAdminMeQuery,
  useAdminPasscodeMutation,
} from '@/store/api';
import { ConfirmButton, PageHead, ago, failed } from './admin-ui';
import { InfoTip } from './info';

const ROLE: Record<AdminRole, string> = { super: 'Super admin', admin: 'Admin', analyst: 'Analyst' };

export function AdminsPage() {
  const q = useAdminAccountsQuery();
  const me = useAdminMeQuery();
  const [change, changing] = useAdminAccountChangeMutation();
  /** a link to show once: a new invite, or a reset */
  const [link, setLink] = useState<{ email: string; link: string; emailed: boolean } | null>(null);
  const act = (
    a: AdminAccountRow,
    action: 'role' | 'disable' | 'enable' | 'reset' | 'sessions' | 'remove',
    role?: AdminRole,
  ) =>
    void change({ email: a.email, action, ...(role ? { role } : {}) })
      .unwrap()
      .then((o) => {
        if (o.link) setLink({ email: a.email, link: o.link, emailed: true });
        toast.ok(
          {
            role: 'Role changed',
            disable: 'Disabled: they are signed out',
            enable: 'Enabled',
            reset: 'Passcode reset: send them the new link',
            sessions: 'Their sessions ended',
            remove: 'Removed',
          }[action],
        );
      })
      .catch((e) => toast.error('Not done', messageOf(e)));

  return (
    <div className="flex flex-col gap-5">
      <PageHead page="admins" />
      <Invite onLink={setLink} />
      {link && (
        <Card className="flex flex-col gap-3 p-4" label="Invite link">
          <h2 className="font-semibold">The link for {link.email}</h2>
          <p className="text-[13px] text-ink-300">
            {link.emailed ? 'It was emailed too. ' : 'Email is not set up here: send it to them yourself. '}
            It works once, for 48 hours, and is not shown again.
          </p>
          <CopyField value={link.link} label={'Invite link for ' + link.email} />
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" onClick={() => setLink(null)}>
              Done
            </Button>
          </div>
        </Card>
      )}
      <Card className="overflow-x-auto" label="Admins">
        {!q.data ? (
          q.isError ? (
            <p role="alert" className="p-4 text-short">
              {failed(q)}
            </p>
          ) : (
            <Skeleton className="m-4 h-24" />
          )
        ) : (
          <table className="w-full min-w-[760px] text-left text-[14px]">
            <thead className="ed-label-mono text-ink-500">
              <tr>
                {['Admin', 'Role', 'Status', 'Added', 'Last sign-in', ''].map((h) => (
                  <th key={h} className="p-3 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {q.data.map((a) => {
                const self = a.email === me.data?.email;
                return (
                  <tr key={a.email}>
                    <td className="p-3">
                      <span className="font-semibold">{a.email}</span>
                      {a.fromSettings && (
                        <span className="block text-[12px] text-ink-500">from the server settings</span>
                      )}
                      {self && <span className="block text-[12px] text-ink-500">you</span>}
                    </td>
                    <td className="p-3">
                      <Pill tone={a.role === 'super' ? 'signal' : a.role === 'analyst' ? 'violet' : 'neutral'}>
                        {ROLE[a.role]}
                      </Pill>
                    </td>
                    <td className="p-3">
                      <Pill tone={a.status === 'active' ? 'long' : a.status === 'disabled' ? 'short' : 'amber'}>
                        {a.status}
                      </Pill>
                      {a.status === 'invited' && a.inviteExpiresAt && (
                        <span className="block text-[12px] text-ink-500">{inviteLeft(a.inviteExpiresAt)}</span>
                      )}
                    </td>
                    <td className="p-3 text-ink-300">
                      {a.addedAt ? ago(a.addedAt) : '-'}
                      {a.addedBy && <span className="block text-[12px] text-ink-500">by {a.addedBy}</span>}
                    </td>
                    <td className="p-3 text-ink-300">{a.lastLoginAt ? ago(a.lastLoginAt) : '-'}</td>
                    <td className="p-3">
                      {!a.fromSettings && (
                        <div className="flex flex-wrap justify-end gap-2">
                          {!self && (
                            <select
                              aria-label={`Role of ${a.email}`}
                              value={a.role}
                              disabled={changing.isLoading}
                              onChange={(e) => act(a, 'role', e.target.value as AdminRole)}
                              className="h-9 rounded-lg border border-ink-700 bg-ink-900 px-2 text-[14px] text-paper"
                            >
                              <option value="super">Super admin</option>
                              <option value="admin">Admin</option>
                              <option value="analyst">Analyst</option>
                            </select>
                          )}
                          {a.status === 'disabled' ? (
                            <Button size="sm" variant="secondary" onClick={() => act(a, 'enable')}>
                              Enable
                            </Button>
                          ) : (
                            !self && (
                              <ConfirmButton
                                label="Disable"
                                confirm="Sure? Signs them out"
                                busy={changing.isLoading}
                                onConfirm={() => act(a, 'disable')}
                              />
                            )
                          )}
                          <ConfirmButton
                            label="Reset passcode"
                            confirm="Sure? A new link"
                            busy={changing.isLoading}
                            onConfirm={() => act(a, 'reset')}
                          />
                          {a.status === 'active' && (
                            <ConfirmButton
                              label="End sessions"
                              confirm="Sure? Signs them out"
                              busy={changing.isLoading}
                              onConfirm={() => act(a, 'sessions')}
                            />
                          )}
                          {!self && (
                            <ConfirmButton
                              label="Remove"
                              confirm="Sure? They lose access"
                              busy={changing.isLoading}
                              onConfirm={() => act(a, 'remove')}
                            />
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      <p className="text-[13px] text-ink-500">
        A super admin can do everything, including this page and the emergency controls over a live show. An admin sees
        everything and makes the safe changes (access, limits, badges, reports, results, notes). An analyst sees
        everything and changes nothing. The super admin from the server settings changes their passcode there (pnpm
        admin:hash, then ADMIN_PASSCODE_HASH).
      </p>
    </div>
  );
}

/** how long an invite link still works (read when the list draws; the list refreshes after every change) */
function inviteLeft(t: number): string {
  const ms = t - Date.now();
  if (ms <= 0) return 'link expired';
  const h = Math.max(1, Math.round(ms / 3600_000));
  return `link works ${h} more hour${h === 1 ? '' : 's'}`;
}

function Invite({ onLink }: { onLink: (l: { email: string; link: string; emailed: boolean }) => void }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminRole>('admin');
  const [invite, { isLoading }] = useAdminInviteMutation();
  const go = () => {
    const e = email.trim();
    if (!e.includes('@')) return toast.error('Whose email?', 'Type their email address.');
    void invite({ email: e, role })
      .unwrap()
      .then((o) => {
        onLink({ email: o.account.email, link: o.link, emailed: o.emailed });
        setEmail('');
        toast.ok('Invited', o.emailed ? 'The link was emailed to them.' : 'Copy the link below and send it to them.');
      })
      .catch((e2) => toast.error('Not invited', messageOf(e2)));
  };
  return (
    <Card className="flex flex-col gap-4 p-4" label="Invite an admin">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-1 font-semibold">
          Invite an admin
          <InfoTip term="role.admin" />
        </h2>
        <p className="text-[13px] text-ink-500">
          They set their own passcode from the link (it works once, for 48 hours).
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,260px)_auto] sm:items-end">
        <TextField
          label="Email"
          type="email"
          autoCapitalize="none"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor="admin-role" className="ed-label-mono text-ink-300">
            Role
          </label>
          <select
            id="admin-role"
            value={role}
            onChange={(e) => setRole(e.target.value as AdminRole)}
            className="h-12 w-full min-w-0 rounded-xl border border-ink-700 bg-ink-900 px-4 text-[16px] text-paper"
          >
            <option value="admin">Admin</option>
            <option value="analyst">Analyst (read only)</option>
            <option value="super">Super admin</option>
          </select>
        </div>
        <Button variant="primary" loading={isLoading} onClick={go}>
          Invite
        </Button>
      </div>
    </Card>
  );
}

/** who is signed in, and changing one's own passcode (every session ends, this one too) */
export function MyAccount({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const me = useAdminMeQuery();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [save, { isLoading }] = useAdminPasscodeMutation();
  const go = () => {
    setErr(null);
    if (next.length < ADMIN_PASSCODE_MIN) return setErr(`Use at least ${ADMIN_PASSCODE_MIN} characters.`);
    if (next !== again) return setErr('The two new passcodes are not the same.');
    void save({ current, next })
      .unwrap()
      .then(() => {
        toast.ok('Passcode changed', 'Sign in again with the new one.');
        adminSession.clear();
      })
      .catch((e) => setErr(messageOf(e)));
  };
  const m = me.data;
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="My account"
      description={m ? `${m.email} · ${ROLE[m.role]}` : ''}
      actions={
        m?.fromSettings ? (
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={isLoading} onClick={go}>
              Change passcode
            </Button>
          </>
        )
      }
    >
      {m?.fromSettings ? (
        <Notice tone="info" title="Your passcode is in the server settings">
          Make a new hash with pnpm admin:hash and replace ADMIN_PASSCODE_HASH on the server. Changing
          ADMIN_SIGNING_SECRET signs every admin out.
        </Notice>
      ) : (
        <div className="flex flex-col gap-3">
          <TextField
            label="Current passcode"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
          <TextField
            label="New passcode"
            type="password"
            autoComplete="new-password"
            hint={`At least ${ADMIN_PASSCODE_MIN} characters.`}
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
          <TextField
            label="New passcode again"
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
          />
          {err && (
            <p role="alert" className="text-[14px] text-short">
              {err}
            </p>
          )}
        </div>
      )}
      {m && <p className="mt-3 text-[13px] text-ink-500">This session ends {new Date(m.exp).toLocaleString()}.</p>}
    </Modal>
  );
}
