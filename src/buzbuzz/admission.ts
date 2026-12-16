import type { IncomingMessage } from 'node:http';

interface Connection {
  admit?(req: IncomingMessage): unknown;
  requestRejection?(req: IncomingMessage): unknown;
}

function rejection(value: unknown) {
  return value === 401 || value === 403 ? value : 503;
}

// 新版 webServer 在路由分发前已验证 peer，桌面 IPC 不能靠 HTTP 头重建登录态。
export function admissionError(req: IncomingMessage, getConnection: () => unknown, peer?: unknown) {
  try {
    if (peer !== undefined) {
      const p = peer as { id?: string; signal?: AbortSignal; principal?: unknown };
      if (p?.signal?.aborted) return 401;
      return typeof p?.id === 'string' && p.id && p.principal && p.signal?.aborted === false ? 0 : 503;
    }
    const conn = getConnection() as Connection | undefined;
    if (typeof conn?.admit === 'function') {
      const result = conn.admit(req);
      if (!result || typeof result !== 'object') return 503;
      if ('rejection' in result) return rejection(result.rejection);
      return 'peer' in result && result.peer && typeof result.peer === 'object' ? 0 : 503;
    }
    if (typeof conn?.requestRejection !== 'function') return 503;
    const denied = conn.requestRejection(req);
    return denied === undefined ? 0 : rejection(denied);
  } catch {
    return 503;
  }
}
