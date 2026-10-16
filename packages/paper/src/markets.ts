// The markets Paper lists: Phoenix's crypto perpetuals, which trade around the clock (its stocks and commodities keep
// market hours and are not listed: outside them the book stops and trading would pause). Checked against Phoenix's live
// book on 16 Oct 2026: every market answered. `anchor` is only a starting point for rehearsal prices, never shown as a
// real price. `mint` is the Solana token Jupiter prices it by for the independent price check: only where Jupiter's price
// matched Phoenix's within 1.5%; null means the check is unavailable and the market trades marked unchecked. The "k"
// markets are priced per 1,000 tokens, so no mint checks them. `maxLeverage` is Phoenix's own (the feed refreshes it).

export interface MarketInfo {
  sym: string;
  name: string;
  /** decimals shown */
  dec: number;
  /** a starting price for rehearsal prices only (never shown as a real price) */
  anchor: number;
  /** the Solana mint Jupiter prices it by (the independent price check); null: unchecked */
  mint: string | null;
  maxLeverage: number;
}

const m = (
  sym: string,
  name: string,
  dec: number,
  anchor: number,
  maxLeverage: number,
  mint: string | null = null,
): MarketInfo => ({
  sym,
  name,
  dec,
  anchor,
  mint,
  maxLeverage,
});

/** SOL, BTC and ETH first (the desk opens on the first), then by open interest on Phoenix. */
const LIST: MarketInfo[] = [
  m('SOL', 'Solana', 2, 106.3, 25, 'So11111111111111111111111111111111111111112'),
  m('BTC', 'Bitcoin', 0, 82250, 40, '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh'),
  m('ETH', 'Ethereum', 1, 2454, 25, '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs'),
  m('ZEC', 'Zcash', 1, 1233, 10, 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS'),
  m('NEAR', 'NEAR Protocol', 4, 5.21, 10, '3ZLekZYq2qkZiSpnSvabjit34tUkjSwD1JFuW9as9wBG'),
  m('XPL', 'Plasma', 6, 0.08542, 10),
  m('HYPE', 'Hyperliquid', 3, 81.18, 10, '98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g'),
  m('LIT', 'Lighter', 4, 3.019, 5),
  m('BP', 'Backpack', 4, 1.038, 5, 'BPxxfRCXkUVhig4HS1Lh7kZqV6SPJhzfEk4x6fVBjPCy'),
  m('JTO', 'Jito', 5, 0.4732, 5, 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL'),
  m('ZRO', 'LayerZero', 4, 2.24, 5),
  m('PUMP', 'Pump.fun', 7, 0.004507, 10, 'pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn'),
  m('BNB', 'BNB', 2, 731.1, 10),
  m('MON', 'Monad', 6, 0.02337, 5),
  m('CHIP', 'Chip', 6, 0.04931, 5),
  m('SUI', 'Sui', 4, 1.039, 10),
  m('MEGA', 'MegaETH', 6, 0.04699, 5),
  m('RENDER', 'Render', 4, 1.937, 5, 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof'),
  m('UNI', 'Uniswap', 4, 7.446, 10),
  m('ONDO', 'Ondo', 5, 0.4674, 10),
  m('ANSEM', 'ANSEM', 5, 0.1129, 3, '9cRCn9rGT8V2imeM2BaKs13yhMEais3ruM3rPvTGpump'),
  m('FET', 'Artificial Superintelligence Alliance', 5, 0.2031, 5),
  m('JUP', 'Jupiter', 5, 0.3109, 10, 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'),
  m('CRV', 'Curve DAO', 5, 0.3478, 10),
  m('STONK', 'STONK', 5, 0.1207, 3, '6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx'),
  m('MORPHO', 'Morpho', 4, 2.478, 5, 'Morpho2VPeTr2E1Jx6monxCzF7mqwUnjz74RdwLXYyP'),
  m('PONS', 'Pons', 5, 0.3386, 3),
  m('AAVE', 'Aave', 2, 160.8, 10),
  m('VIRTUAL', 'Virtuals Protocol', 5, 0.6888, 5, '3iQL8BFS2vE7mww4ehAqQHAsbmRNCrPxizWAT2Zfyr9y'),
  m('FARTCOIN', 'Fartcoin', 5, 0.1582, 10, '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump'),
  m('TAO', 'Bittensor', 2, 286.7, 5, 'taoC6xyv2v8tDLcev4uaGUgV4vdQsWJrGft2kcBRrBY'),
  m('LINK', 'Chainlink', 3, 12.58, 10),
  m('XRP', 'XRP', 4, 1.34, 15, '6UpQcMAb5xMzxc7ZfPaVMgx3KqsvKZdT5U718BzD5We2'),
  m('MET', 'Meteora', 5, 0.371, 5, 'METvsvVRapdj9cFLzq4Tr43xK4tAjQfwX76z3n6mWQL'),
  m('VVV', 'Venice Token', 3, 24.36, 5),
  m('ENA', 'Ethena', 5, 0.2041, 10),
  m('kBONK', 'Bonk (1,000)', 7, 0.003105, 10),
  m('XLM', 'Stellar', 5, 0.1834, 5),
  m('DOGE', 'Dogecoin', 6, 0.082, 10, 'DoGEV7LASBkQbibMc5k5vKnTZoMg423GpJ5QtJEGfm7R'),
  m('ARB', 'Arbitrum', 5, 0.1954, 15),
  m('kPEPE', 'Pepe (1,000)', 7, 0.004095, 10),
  m('AVAX', 'Avalanche', 3, 10.11, 10),
  m('RAY', 'Raydium', 4, 1.86, 5, '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R'),
  m('LTC', 'Litecoin', 3, 60.76, 10),
  m('FIL', 'Filecoin', 4, 1.134, 5),
  m('WLD', 'Worldcoin', 5, 0.5016, 10),
  m('TRX', 'Tron', 5, 0.3348, 10, 'GbbesPbaYh5uiAZSYNXTc7w9jty1rpg3P9L4JeN4LkKc'),
  m('ADA', 'Cardano', 5, 0.2303, 10),
  m('SKR', 'Seeker', 6, 0.01543, 3, 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'),
  m('ORCA', 'Orca', 4, 1.957, 5, 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE'),
  m('kSHIB', 'Shiba Inu (1,000)', 7, 0.005137, 10),
];

export const MARKETS: Record<string, MarketInfo> = Object.fromEntries(LIST.map((x) => [x.sym, x]));
/** every listed market, in the order the desk's picker shows them */
export const DEFAULT_SYMBOLS = LIST.map((x) => x.sym);
