// The typed REST client: every call is checked against packages/contract at compile time.
import { initClient } from '@ts-rest/core';
import { contract } from '@earnduel/contract';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export const api = initClient(contract, {
  baseUrl: API_URL,
  baseHeaders: {},
  throwOnUnknownStatus: false,
});
