import type { Env } from './env';
import { readSigner } from './cert';
import { importSigningKey } from './key';
import { signDetached } from './cms';
import { fromB64 } from './b64';
import { PIX_TOOL_PATH } from '../src/config';
import { ACQUISITION_HEADER, acquisitionSource } from '../src/lib/acquisition';

type Signer = {
  key: CryptoKey;
  cert: Uint8Array;
  chain: Uint8Array[];
  notAfter: Date;
};

// Parsed once per isolate, keyed on the env strings so a changed secret reloads.
let cached: { k: string; p: Promise<Signer> } | undefined;

function loadSigner(env: Env): Promise<Signer> {
  const k = [env.PASS_KEY_PKCS8, env.PASS_CERT_B64, env.WWDR_CERT_B64].join(
    '\0',
  );
  if (cached?.k === k) return cached.p;
  const p = (async () => {
    const cert = fromB64(env.PASS_CERT_B64);
    return {
      key: await importSigningKey(env.PASS_KEY_PKCS8),
      cert,
      chain: [fromB64(env.WWDR_CERT_B64)],
      notAfter: readSigner(cert).notAfter,
    };
  })();
  const entry = { k, p };
  cached = entry;
  p.catch(() => {
    if (cached === entry) cached = undefined;
  });
  return p;
}

const HARDENING = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function text(status: number, body: string, extra: HeadersInit = {}) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
      ...HARDENING,
      ...extra,
    },
  });
}

/** Reads the body, giving up as soon as it passes 32 bytes. Null unless exactly 32. */
async function readExactly32(request: Request): Promise<Uint8Array | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const out = new Uint8Array(32);
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.length > 32) {
      await reader.cancel().catch(() => {});
      return null;
    }
    out.set(value, n);
    n += value.length;
  }
  return n === 32 ? out : null;
}

type Outcome = 'signed' | 'rate_limited' | 'pix_tool_view' | 'pix_sign_view';

/** Records one outcome with country and, for a signature, an allowlisted campaign label. */
function count(env: Env, request: Request, outcome: Outcome) {
  const country = (request as Request & { cf?: { country?: string } }).cf?.country ?? 'XX';
  const blobs: string[] = [outcome, country];
  const source = outcome === 'signed' ? acquisitionSource(request.headers.get(ACQUISITION_HEADER)) : undefined;
  if (source) blobs.push(source);
  try {
    env.SIGN_STATS?.writeDataPoint({ indexes: [outcome], blobs, doubles: [1] });
  } catch {
    // Counting must never break signing.
  }
}

async function sign(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST')
    return text(405, 'Method not allowed', { Allow: 'POST' });

  const site = request.headers.get('Sec-Fetch-Site');
  if (site !== null && site !== 'same-origin') return text(403, 'Forbidden');

  if (env.SIGN_LIMITER) {
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const { success } = await env.SIGN_LIMITER.limit({ key });
    if (!success) {
      count(env, request, 'rate_limited');
      return text(429, 'Too many requests');
    }
  }

  const declared = request.headers.get('Content-Length');
  if (declared !== null && declared !== '32') return text(400, 'Bad request');
  const digest = await readExactly32(request);
  if (!digest) return text(400, 'Bad request');

  try {
    const signer = await loadSigner(env);
    const der = await signDetached(digest, signer, new Date());
    count(env, request, 'signed');
    return new Response(der, {
      headers: { 'Content-Type': 'application/octet-stream', ...HARDENING },
    });
  } catch {
    return text(500, 'Signing unavailable');
  }
}

async function health(env: Env): Promise<Response> {
  try {
    const { notAfter } = await loadSigner(env);
    return Response.json(
      {
        ok: true,
        certNotAfter: notAfter.toISOString(),
        rateLimit: env.SIGN_LIMITER !== undefined,
      },
      { headers: HARDENING },
    );
  } catch {
    return Response.json(
      { ok: false, rateLimit: env.SIGN_LIMITER !== undefined },
      { status: 503, headers: HARDENING },
    );
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/api/sign') return sign(request, env);
    if (pathname === '/api/health' && request.method === 'GET')
      return health(env);
    if (pathname === '/api' || pathname.startsWith('/api/'))
      return text(404, 'Not found');
    const response = await env.ASSETS.fetch(request);
    if (
      pathname === PIX_TOOL_PATH &&
      request.method === 'GET' &&
      request.headers.get('Sec-Fetch-Dest') === 'document' &&
      response.ok &&
      response.headers.get('Content-Type')?.startsWith('text/html')
    ) {
      count(env, request, searchParams.get('via') === 'placa' ? 'pix_sign_view' : 'pix_tool_view');
    }
    return response;
  },
} satisfies { fetch(request: Request, env: Env): Promise<Response> };
