// Every coin move of coin predictions goes through here, and nowhere else: it is where the coin books' accounts
// (docs/COINS.md; modules/points/books.ts) meet the markets. A market holds its coins in its own account, `market:<id>`.
//
//   userId set   that person's wallet changes by `amt`: `trade` (a buy is negative: wallet to market; a sale positive:
//                market to wallet) and `payout` (winnings, or what a void gives back: market to wallet). The person's
//                ledger row is of kind `pool`, once per ref.
//   userId null  the house's side: `seed` (amt < 0: Play into the market), `fee` (amt > 0: the market's fee, half
//                Treasury, half Burned; amt < 0: a void giving the fees back, from the Treasury, as Burned only grows)
//                and `settle` (what is left in the market, back to Play). The same figures are kept on the market.
//
// A market that must pay more than it holds (one opened before the books did) is covered by Play first (books.ts).
import type { Points, Tx } from '../points/service';

export interface HouseMove {
  userId: string | null;
  amt: number;
  kind: 'trade' | 'payout' | 'seed' | 'fee' | 'settle';
  marketId: string;
  /** one move for one ref (a person's own) */
  ref: string;
  label: string;
}

export function createHouse(points: Pick<Points, 'coinMoveIn' | 'books' | 'playLow'>) {
  const { books } = points;
  return {
    /** false: the person does not have the coins (nothing moved) */
    async move(tx: Tx, m: HouseMove): Promise<boolean> {
      const game = 'market:' + m.marketId;
      if (m.userId !== null)
        return m.amt === 0 || points.coinMoveIn(tx, m.userId, m.amt, 'pool', m.label, m.ref, { game });
      /* the house's own rows are told apart from people's `pm:` refs */
      const ref = 'house:' + m.ref;
      switch (m.kind) {
        case 'seed':
          await books.post(tx, {
            from: 'play',
            to: game,
            amt: -m.amt,
            kind: 'seed',
            flow: 'transfer',
            label: m.label,
            of: game,
            ref,
          });
          return true;
        case 'fee':
          if (m.amt > 0) await books.fee(tx, game, m.amt, { label: m.label, of: game, ref });
          else if (m.amt < 0)
            await books.post(tx, {
              from: 'treasury',
              to: game,
              amt: -m.amt,
              kind: 'feeback',
              flow: 'transfer',
              label: m.label,
              of: game,
              ref,
            });
          return true;
        case 'settle':
          await books.close(tx, game, m.label.replace(/^Back to the house · /, ''));
          return true;
        default:
          throw new Error('a house move has no person: ' + m.kind);
      }
    },
    /** Play is too low to seed a new market: none opens until the Monday top-up (open ones settle as ever) */
    playLow: (seed: number) => points.playLow(seed),
  };
}
export type House = ReturnType<typeof createHouse>;
