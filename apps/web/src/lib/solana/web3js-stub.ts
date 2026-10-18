/**
 * ConnectorKit lazily imports `@solana/web3.js`, but only to hand back a web3.js transaction object when the caller passed
 * one in. EarnDuel passes raw bytes and gets raw bytes back, so that path never runs. Aliasing the package to this file (see
 * `next.config.ts`) keeps a large legacy SDK out of the bundle. If the path is ever reached, fail loudly rather than quietly.
 */
function unavailable(): never {
  throw new Error('@solana/web3.js is not bundled here; pass and expect raw transaction bytes.');
}

export const Transaction = { from: unavailable };
export const VersionedTransaction = { deserialize: unavailable };
