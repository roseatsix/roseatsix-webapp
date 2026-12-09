/// <reference lib="webworker" />
import { ops, type OpName } from './ops';

/** Toolkit Web Worker: runs one op per message, so heavy file work stays off the page. */
self.onmessage = async (e: MessageEvent<{ id: number; op: OpName; args: unknown[] }>) => {
  const { id, op, args } = e.data;
  try {
    const fn = ops[op] as (...a: unknown[]) => Promise<unknown> | unknown;
    const result = await fn(...args);
    const transfer = result instanceof Uint8Array ? [result.buffer] : Array.isArray(result) ? result.filter((x) => x instanceof Uint8Array).map((x) => (x as Uint8Array).buffer) : [];
    (self as unknown as Worker).postMessage({ id, result }, transfer as Transferable[]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
