# marketdesk: the page behind Zuby's button

`GET /v1/markets/:sym/desk?tf=` (contract `marketdesk.ts`). Sections, each with a line and its detail, only when there is
something to say:

| Section  | From                         | Which markets                                               |
| -------- | ---------------------------- | ----------------------------------------------------------- |
| business | CoinGecko, DefiLlama         | any with a CoinGecko coin whose price is within 10% of ours |
| holders  | CoinGecko on-chain           | tokens (not coins with their own chain): Solana first       |
| pools    | CoinGecko on-chain           | tokens with over $25,000 in pools                           |
| funding  | Phoenix                      | Perps                                                       |
| news     | CoinGecko news and insights  | any with a coin                                             |
| range    | our candles, Zuby's forecast | any with enough record                                      |
| calls    | ours                         | Perps                                                       |

- A Perps market's coin is the one Phoenix names (`metadata.coinGeckoId`); a CoinGecko market's is the registry's.
- Kept in memory per source (1 h coin and holders, 5 min pools, 30 min news, 1 min funding); a failure keeps the last
  good answer. CoinGecko reads stop at `ED_DESK_CG_PER_DAY`.
- Hourly, for tokens opened in the last 7 days: largest holders and top traders into `desk_snapshots` (kept 8 days). The
  comparisons (whales, new money, what the best traders did) are against the reading about a day old.
- Phoenix publishes no long against short split, so funding has none.
