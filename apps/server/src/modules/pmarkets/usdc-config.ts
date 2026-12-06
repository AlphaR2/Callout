// Which chain USDC questions run on, from the settings. Devnet has defaults for everything but the server wallet.
// Mainnet is real money: it stays off until every one of its values is set, and devnet's are never used for it.
import { PMAMM } from '@earnduel/contract';
import type { Env } from '../../core/env';
import { type ChainConfig, secretBytes } from './chain';
import type { UsdcSettings } from './usdc';

export const MAINNET_NEEDS = [
  'ED_PM_RPC_URL',
  'ED_PM_SERVER_KEY',
  'ED_PM_MAINNET_SEED_USDC',
  'ED_PM_MAINNET_DAILY_PER_ANALYST',
  'ED_PM_MAINNET_DAILY_TOTAL',
  'ED_PM_MAINNET_BET_CAP_USDC',
  'ED_PM_MAINNET_MARKET_CAP_USDC',
  'ED_PM_MAINNET_WARN_SOL',
  'ED_PM_MAINNET_WARN_USDC',
] as const;

const UNIT = 1_000_000;

export function usdcConfig(env: Env): { chain: ChainConfig | null; settings: UsdcSettings; off: string | null } {
  const main = env.ED_PM_CHAIN === 'mainnet-beta';
  const settings: UsdcSettings = {
    seed: ((main ? env.ED_PM_MAINNET_SEED_USDC : env.ED_PM_DEVNET_SEED_USDC) ?? 50) * UNIT,
    betCap: ((main ? env.ED_PM_MAINNET_BET_CAP_USDC : env.ED_PM_DEVNET_BET_CAP_USDC) ?? 100) * UNIT,
    marketCap: ((main ? env.ED_PM_MAINNET_MARKET_CAP_USDC : env.ED_PM_DEVNET_MARKET_CAP_USDC) ?? 5000) * UNIT,
    dailyPerAnalyst: (main ? env.ED_PM_MAINNET_DAILY_PER_ANALYST : env.ED_PM_DEVNET_DAILY_PER_ANALYST) ?? 3,
    dailyTotal: (main ? env.ED_PM_MAINNET_DAILY_TOTAL : env.ED_PM_DEVNET_DAILY_TOTAL) ?? 10,
    closePct: env.ED_PM_MARKET_CLOSE_PCT ?? 100 / 3,
    minBeforeMin: env.ED_PM_MARKET_MIN_BEFORE_MIN ?? 15,
    minLifeMin: env.ED_PM_USDC_MIN_LIFE_MIN ?? 30,
    warnSol: (main ? env.ED_PM_MAINNET_WARN_SOL : env.ED_PM_DEVNET_WARN_SOL) ?? 0.5,
    warnUsdc: (main ? env.ED_PM_MAINNET_WARN_USDC : env.ED_PM_DEVNET_WARN_USDC) ?? 200,
  };
  const off = (why: string | null) => ({ chain: null, settings, off: why });
  if (!env.ED_PM_CHAIN) return off(null);
  const missing = main
    ? MAINNET_NEEDS.filter((k) => env[k] === undefined)
    : env.ED_PM_SERVER_KEY
      ? []
      : ['ED_PM_SERVER_KEY'];
  if (missing.length) return off(`USDC questions are off: set ${missing.join(', ')}`);
  try {
    secretBytes(env.ED_PM_SERVER_KEY!);
  } catch (e) {
    return off(`USDC questions are off: ${(e as Error).message}`);
  }
  return {
    settings,
    off: null,
    chain: {
      cluster: env.ED_PM_CHAIN,
      rpcUrl: env.ED_PM_RPC_URL ?? PMAMM.devnet.rpc,
      program: PMAMM.program,
      mint: main ? PMAMM.mainnet.mint : PMAMM.devnet.mint,
      secretKey: env.ED_PM_SERVER_KEY!,
    },
  };
}
