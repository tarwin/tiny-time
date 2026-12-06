// The backend, typed: call('saveEntry', {...}) checks its params and result
// against shared/api.ts, and on('tick', fn) its event data.
import type { Api, ApiName, Events } from '@shared/api.ts';

type Params<K extends ApiName> = Parameters<Api[K]> extends [] ? [] : [Parameters<Api[K]>[0]];

export function call<K extends ApiName>(name: K, ...params: Params<K>): Promise<ReturnType<Api[K]>> {
  return tiny.api.call(name, (params[0] ?? {}) as Record<string, unknown>) as Promise<ReturnType<Api[K]>>;
}

export function on<K extends keyof Events>(name: K, fn: (data: Events[K]) => void): () => void {
  return tiny.api.on(name, fn as (data: unknown) => void);
}

/** a backend error's message, without "Error: " */
export const errMsg = (e: unknown) => String((e as Error)?.message || e).replace(/^Error:\s*/, '');
