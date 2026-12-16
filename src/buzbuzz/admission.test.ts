import { it, expect, vi } from 'vitest';
import { admissionError } from './admission.ts';
import { registerRoutes, type WebRoute } from './routes.ts';
import type { IncomingMessage } from 'node:http';

const req = { headers: {} } as IncomingMessage;
const check = (conn: unknown, peer?: unknown) => admissionError(req, () => conn, peer);
it('accepts the authenticated desktop peer only while live', () => {
  const ctl = new AbortController();
  const peer = { id:'test', principal:{}, signal:ctl.signal };
  expect(check(undefined, peer)).toBe(0);
  ctl.abort();
  expect(check(undefined, peer)).toBe(401);
  expect(check(undefined, {})).toBe(503);
});
it('supports both connection APIs and never falls back on refusal', () => {
  const requestRejection = vi.fn(() => undefined);
  expect(check({ admit: () => ({ rejection:403 }), requestRejection })).toBe(403);
  expect(requestRejection).not.toHaveBeenCalled();
  expect(check({ requestRejection })).toBe(0);
  expect(check({ requestRejection: () => 401 })).toBe(401);
  expect(check({ admit: () => ({peer:{id:'test'}}) })).toBe(0);
  expect(check({ admit: () => null })).toBe(503);
  expect(check({ admit: () => { throw Error(); } })).toBe(503);
  expect(check(undefined)).toBe(503);
});
it('requires host authentication on every route before touching plugin state',async () => {
  const routes: WebRoute[] = [];
  const stub = {} as never;
  registerRoutes({register(r){ expect(r.auth).toBe('required'); routes.push(r); return () => {}; }}, () => undefined,stub,stub,stub,stub);
  expect(routes).toHaveLength(6);
  for(const route of routes){
    const res = { writeHead:vi.fn(), end:vi.fn() };
    await route.handler(req,res as never);
    expect(res.writeHead).toHaveBeenCalledWith(503,expect.anything());
  }
});
