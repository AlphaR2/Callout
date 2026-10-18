import { describe, expect, it } from 'vitest';
import {
  COMMON_PROGRAMS,
  PROGRAMS,
  TxError,
  checkTx,
  compileV0,
  decode,
  encode,
  parseTx,
  type Instruction,
} from '../src';

/* keys and bytes fixed so the golden transaction below can be compared byte for byte; it was written by the official
   @solana/web3.js (1.98.4) from these same inputs */
const key = (n: number) => encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + n) % 256));
const payer = key(1),
  vault = key(2),
  other = key(3),
  program = key(4);
const blockhash = encode(Uint8Array.from({ length: 32 }, (_, i) => i + 1));
const GOLDEN =
  '0100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000800100030501080f161d242b323940474e555c636a71787f868d949ba2a9b0b7bec5ccd3da020910171e252c333a41484f565d646b727980878e959ca3aab1b8bfc6cdd4db040b121920272e353c434a51585f666d747b828990979ea5acb3bac1c8cfd6dd030a11181f262d343b424950575e656c737a81888f969da4abb2b9c0c7ced5dc00000000000000000000000000000000000000000000000000000000000000000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f2002020300010303090807040200010c02000000010000000000000000';

const ix = (programId: string, keys: Array<[string, boolean, boolean]>, data: number[]): Instruction => ({
  programId,
  accounts: keys.map(([pubkey, isSigner, isWritable]) => ({ pubkey, isSigner, isWritable })),
  data: Uint8Array.from(data),
});
const allowed = [...COMMON_PROGRAMS, program];
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const lamports = (n: number) => [
  2,
  0,
  0,
  0,
  ...Array.from({ length: 8 }, (_, i) => Math.floor(n / 2 ** (8 * i)) & 0xff),
];

describe('base58', () => {
  it('round-trips, keeps leading zeros, and refuses other characters', () => {
    expect(encode(decode(payer))).toBe(payer);
    expect(encode(Uint8Array.from([0, 0, 1, 2, 3]))).toBe('11' + encode(Uint8Array.from([1, 2, 3])));
    expect(decode('11' + encode(Uint8Array.from([1, 2, 3])))).toEqual(Uint8Array.from([0, 0, 1, 2, 3]));
    expect(() => decode('0OIl')).toThrow();
  });
  it('knows the system program is 32 zero bytes', () => {
    expect(decode(PROGRAMS.system)).toEqual(new Uint8Array(32));
  });
});

describe('compiling a venue’s instructions', () => {
  const instructions = [
    ix(
      program,
      [
        [payer, true, true],
        [vault, false, true],
        [other, false, false],
      ],
      [9, 8, 7],
    ),
    ix(
      PROGRAMS.system,
      [
        [payer, true, true],
        [vault, false, true],
      ],
      [2, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    ),
  ];
  it('writes the same bytes as the official library, unsigned', () => {
    expect(hex(compileV0({ payer, blockhash, instructions, allowed }))).toBe(GOLDEN);
  });
  it('reads back what it wrote', () => {
    const t = parseTx(compileV0({ payer, blockhash, instructions, allowed }));
    expect(t.version).toBe(0);
    expect(t.accountKeys[0]).toBe(payer);
    expect(t.blockhash).toBe(blockhash);
    expect(t.instructions).toHaveLength(2);
    expect(t.instructions[0]!.programId).toBe(program);
    expect(t.instructions[0]!.accounts.map((a) => [a.isSigner, a.isWritable])).toEqual([
      [true, true],
      [false, true],
      [false, false],
    ]);
    expect(t.signatures.every((s) => s.every((b) => b === 0))).toBe(true);
    expect(t.lookups).toBe(0);
  });
  it('reads the official library’s bytes too', () => {
    const t = parseTx(Uint8Array.from(Buffer.from(GOLDEN, 'hex')));
    expect(t.accountKeys[0]).toBe(payer);
    expect(t.instructions.map((i) => i.programId)).toEqual([program, PROGRAMS.system]);
  });
  it('refuses another signer, an unlisted program, nothing at all, and a bad key', () => {
    const base = { payer, blockhash, allowed };
    expect(() => compileV0({ ...base, instructions: [ix(program, [[other, true, true]], [1])] })).toThrowError(
      expect.objectContaining({ code: 'extra_signer' }),
    );
    expect(() => compileV0({ ...base, instructions: [ix(key(9), [[payer, true, true]], [1])] })).toThrowError(
      expect.objectContaining({ code: 'program' }),
    );
    expect(() => compileV0({ ...base, instructions: [] })).toThrowError(expect.objectContaining({ code: 'empty' }));
    expect(() => compileV0({ ...base, instructions: [ix(program, [['nope', false, false]], [])] })).toThrowError(
      TxError,
    );
  });
  it('refuses bytes that are no transaction', () => {
    expect(() => parseTx(Uint8Array.from([1, 2, 3]))).toThrowError(expect.objectContaining({ code: 'malformed' }));
  });
});

describe('the static checks', () => {
  const rules = { wallet: payer, programs: allowed };
  const build = (ixs: Instruction[]) => compileV0({ payer, blockhash, instructions: ixs, allowed });
  const tokenIx = (kind: number, extra: number[] = [], keys: Array<[string, boolean, boolean]> = []) =>
    ix(PROGRAMS.token, [[payer, true, true], ...keys], [kind, ...extra]);

  it('passes a plain purchase', () => {
    expect(
      checkTx(
        build([
          ix(
            program,
            [
              [payer, true, true],
              [vault, false, true],
            ],
            [1, 2, 3],
          ),
        ]),
        rules,
      ).problems,
    ).toEqual([]);
  });
  it('refuses a payer that is not the wallet, signed bytes, and bytes that are no transaction', () => {
    const t = build([ix(program, [[payer, true, true]], [1])]);
    expect(checkTx(t, { ...rules, wallet: other }).problems.join()).toMatch(/fee payer/);
    const signed = Uint8Array.from(t);
    signed[1] = 7;
    expect(checkTx(signed, rules).problems.join()).toMatch(/already signed/);
    expect(checkTx(Uint8Array.from([1, 2, 3]), rules).problems.join()).toMatch(/not a readable transaction/);
  });
  it('refuses a transaction with lookup tables', () => {
    const t = Uint8Array.from(build([ix(program, [[payer, true, true]], [1])]));
    /* the trailing 0 is the lookup-table count: one table with no indexes is still a table */
    const withTable = Uint8Array.from([...t.slice(0, -1), 1, ...decode(key(5)), 0, 0]);
    expect(checkTx(withTable, rules).problems.join()).toMatch(/lookup tables/);
  });
  it('refuses tokens being handed to someone: approve, set authority, and a close into another account', () => {
    expect(checkTx(build([tokenIx(4, [0, 0, 0, 0, 0, 0, 0, 1])]), rules).problems.join()).toMatch(/give away/);
    expect(checkTx(build([tokenIx(6, [0, 1])]), rules).problems.join()).toMatch(/give away/);
    expect(checkTx(build([tokenIx(9, [], [[other, false, true]])]), rules).problems.join()).toMatch(
      /closes a token account/,
    );
  });
  it('counts the tokens a visible transfer takes and holds it to what the person was told', () => {
    const amount = [0x40, 0x42, 0x0f, 0, 0, 0, 0, 0]; // 1,000,000 = $1
    const transfer = ix(
      PROGRAMS.token,
      [
        [vault, false, true],
        [other, false, true],
        [payer, true, false],
      ],
      [3, ...amount],
    );
    expect(checkTx(build([transfer]), { ...rules, maxTokenOut: 1_020_000n }).problems).toEqual([]);
    expect(checkTx(build([transfer]), { ...rules, maxTokenOut: 500_000n }).problems.join()).toMatch(
      /you were told at most/,
    );
  });
  it('limits system transfers and the priority fee, and refuses a durable nonce', () => {
    const sys = (n: number) =>
      ix(
        PROGRAMS.system,
        [
          [payer, true, true],
          [vault, false, true],
        ],
        lamports(n),
      );
    expect(checkTx(build([sys(5_000_000)]), rules).problems).toEqual([]);
    expect(checkTx(build([sys(900_000_000)]), rules).problems.join()).toMatch(/lamports/);
    const price = (microLamports: number) =>
      ix(
        PROGRAMS.computeBudget,
        [],
        [3, ...Array.from({ length: 8 }, (_, i) => Math.floor(microLamports / 2 ** (8 * i)) & 0xff)],
      );
    expect(checkTx(build([price(1_000_000_000), sys(1)]), rules).problems.join()).toMatch(/priority fee/);
    expect(checkTx(build([ix(PROGRAMS.system, [[payer, true, true]], [4, 0, 0, 0])]), rules).problems.join()).toMatch(
      /durable nonce/,
    );
  });
});
