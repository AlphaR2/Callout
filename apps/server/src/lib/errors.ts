// One error shape for every refusal: { error: { code, message } } with an HTTP status. Messages are written for people.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

/** Refuse the request. A declared function (not an arrow) so TypeScript narrows after `if (…) fail(…)`. */
export function fail(status: number, code: string, message?: string): never {
  throw new ApiError(status, code, message);
}

export const isApiError = (e: unknown): e is { status: number; code: string; message: string } =>
  !!e &&
  typeof e === 'object' &&
  typeof (e as { status?: unknown }).status === 'number' &&
  typeof (e as { code?: unknown }).code === 'string';
