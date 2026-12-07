import { runOnce, type Env } from './run';

interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

export default {
  scheduled(_event: unknown, env: Env, ctx: Ctx) {
    ctx.waitUntil(
      runOnce(env, (u, i) => fetch(u, i), Date.now()).then(
        (r) => console.log(JSON.stringify(r)), // counts only: no ids, titles or tokens
        (e) => console.error(String(e))
      )
    );
  }
};
