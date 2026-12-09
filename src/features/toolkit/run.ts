import type { OpName, Ops } from './ops';

/**
 * Runs a toolkit op in the Web Worker. Browsers without OffscreenCanvas (older iOS) run it on the page,
 * as the image steps need a canvas.
 */
let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.error !== undefined) w.rej(new Error(e.data.error));
      else w.res(e.data.result);
    };
  }
  return worker;
}

export async function runOp<K extends OpName>(op: K, ...args: Parameters<Ops[K]>): Promise<Awaited<ReturnType<Ops[K]>>> {
  const w = getWorker();
  if (!w) {
    const { ops } = await import('./ops');
    return (await (ops[op] as (...a: unknown[]) => unknown)(...args)) as Awaited<ReturnType<Ops[K]>>;
  }
  const id = ++seq;
  const result = await new Promise<unknown>((res, rej) => {
    waiting.set(id, { res, rej });
    w.postMessage({ id, op, args });
  });
  return result as Awaited<ReturnType<Ops[K]>>;
}
