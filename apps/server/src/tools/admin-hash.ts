// `read -s P; printf %s "$P" | pnpm --filter @earnduel/server admin:hash`: turns the admin passcode (read from standard
// input, so it never appears in a command line, a shell history or a process list) into the value for ADMIN_PASSCODE_HASH.
// It also prints nothing else, so the output can be pasted straight into the host's environment settings.
import { hashPasscode } from '../modules/admin/auth';

const chunks: Buffer[] = [];
for await (const c of process.stdin) chunks.push(c as Buffer);
const passcode = Buffer.concat(chunks)
  .toString('utf8')
  .replace(/[\r\n]+$/, '');
if (passcode.length < 12) {
  console.error('the passcode must be at least 12 characters (a long phrase is better than a short mix)');
  process.exit(2);
}
console.log(await hashPasscode(passcode));
