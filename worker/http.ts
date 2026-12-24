export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (data: unknown, init: ResponseInit = {}) => {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
};

/** Reads a JSON body. Requiring the JSON content type also blocks cross-site form posts. */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get('content-type')?.includes('application/json')) throw new ApiError(415, 'Send JSON.');
  const text = await req.text();
  if (text.length > 8192) throw new ApiError(413, 'Request too large.');
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* handled below */ }
  throw new ApiError(400, 'Malformed JSON.');
}

export const str = (v: unknown, field: string, max = 200): string => {
  if (typeof v !== 'string' || !v || v.length > max) throw new ApiError(400, `Missing or invalid "${field}".`);
  return v;
};
export const int = (v: unknown, field: string, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new ApiError(400, `Missing or invalid "${field}".`);
  return v;
};

// ---------------------------------------------------------------- D1 helpers

/**
 * A statement that aborts its batch when the condition is false. D1 runs a batch as one transaction,
 * so everything before it rolls back too. json() raises an error on malformed input.
 */
export const assertSql = (db: D1Database, condition: string, ...binds: unknown[]) =>
  db.prepare(`SELECT CASE WHEN (${condition}) THEN 1 ELSE json('assertion failed') END`).bind(...binds);

export const isAssertFailure = (e: unknown) => /malformed JSON/i.test(String((e as Error)?.message ?? e));
export const isCheckFailure = (e: unknown, column: string) => {
  const m = String((e as Error)?.message ?? e);
  return /CHECK constraint failed/i.test(m) && m.includes(column);
};
export const isUniqueFailure = (e: unknown, column = '') => {
  const m = String((e as Error)?.message ?? e);
  return /UNIQUE constraint failed/i.test(m) && m.includes(column);
};

/** Uniform float in [0, 1) from the platform CSPRNG. Used for anything a player could profit from predicting. */
export const secureRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
