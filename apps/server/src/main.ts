// The Signalfire API: public, read-only views of the chain plus the offchain explanations (pitches after reveal,
// vetting reports, evidence bundles). It never holds a user's key: users sign in their own wallet in the browser.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { quoteBuy, quoteSell, flagNames, OUTCOME } from '@signalfire/core';
import { startAgents } from './agents.ts';
import { config, explorer } from './config.ts';
import { loadStored } from './evidence.ts';
import { invalidate, snapshot, type Snapshot } from './snapshot.ts';
import { getWire, read } from './store.ts';
import { CREATORS, HOLDERS, IMPOSTOR, agentKey } from './personas.ts';
import { build, me, send } from './tx.ts';

const TERMS =
  'An attention token is NOT equity, NOT a share of revenue, profits or the treasury, and NOT a promise of anything. ' +
  "Its trading fees can only fund the startup's marketing campaigns. Devnet only: no real money.";

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 16_384) throw Object.assign(new Error('body too large'), { status: 413 });
    chunks.push(c as Buffer);
  }
  const v = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Object.assign(new Error('expected a JSON object'), { status: 400 });
  return v as Record<string, unknown>;
}

// A small per-client limit on the endpoints that hit the RPC hardest.
const hits = new Map<string, { n: number; t: number }>();
function limited(req: IncomingMessage, perMin = 30): boolean {
  const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '?').split(',')[0].trim();
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > 60_000) {
    hits.set(ip, { n: 1, t: now });
    return false;
  }
  h.n += 1;
  return h.n > perMin;
}

function json(res: ServerResponse, code: number, body: unknown): void {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(body));
}

interface PitchRecord { creator: string; pitch: string; model: string }
/** Pitches are published only once the chain shows the bid revealed: they're sealed until then. */
function pitchesOf(s: Snapshot, id: number): Record<string, { pitch: string; model: string }> {
  const c = s.campaigns.find((x) => x.id === id);
  if (!c) return {};
  const revealed = new Set(c.bids.filter((b) => b.revealed).map((b) => b.creator));
  const recs = read<PitchRecord[]>(`pitches/${id}.json`, []);
  return Object.fromEntries(recs.filter((r) => revealed.has(r.creator)).map((r) => [r.creator, { pitch: r.pitch, model: r.model }]));
}

const names = (): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const p of [...CREATORS, IMPOSTOR]) {
    const k = agentKey(p.key);
    if (k) out[k.publicKey.toBase58()] = p.title;
  }
  for (const h of HOLDERS) {
    const k = agentKey(h.key);
    if (k) out[k.publicKey.toBase58()] = `${h.name} (holder agent)`;
  }
  return out;
};

function evidenceSummary(symbol: string) {
  const e = loadStored(symbol);
  if (!e) return null;
  return { hash: e.hash, builtAt: e.bundle.builtAt, signals: e.bundle.signals, items: e.bundle.items.length, model: e.bundle.summary.model, tx: e.tx ?? null };
}

function publicState(s: Snapshot) {
  const sum = (f: (x: Snapshot['startups'][number]) => string) => s.startups.reduce((a, x) => a + BigInt(f(x)), 0n).toString();
  const done = s.campaigns.filter((c) => c.phase === 'completed');
  const results = done.reduce((a, c) => a + c.results, 0);
  const spend = done.reduce((a, c) => a + BigInt(c.price), 0n);
  return {
    at: s.at,
    cluster: config.cluster,
    terms: TERMS,
    config: s.config,
    names: names(),
    startups: s.startups.map((st) => ({ ...st, evidence: { ...st.evidence, local: evidenceSummary(st.symbol) } })),
    campaigns: s.campaigns.map((c) => ({ ...c, pitches: pitchesOf(s, c.id) })),
    creators: s.creators.map((c) => ({ ...c, vetting: read<unknown>(`vetting/${c.wallet}.json`, null) })),
    totals: {
      feesIn: sum((x) => x.feesIn),
      available: sum((x) => x.available),
      committed: sum((x) => x.committed),
      paid: sum((x) => x.paid),
      volume: sum((x) => x.volume),
      paidToFounders: '0',
      campaignsFunded: s.campaigns.filter((c) => ['running', 'completed', 'expired'].includes(c.phase)).length,
      campaignsCompleted: done.length,
      results,
      costPerResult: results > 0 ? (spend / BigInt(results)).toString() : null,
    },
  };
}

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/health') return json(res, 200, { ok: true });
    if (req.method === 'POST' && (p === '/api/tx' || p === '/api/send')) {
      if (limited(req)) return json(res, 429, { error: 'too many requests; wait a minute' });
      const body = await readBody(req);
      if (p === '/api/tx') {
        try {
          return json(res, 200, await build(body));
        } catch (e) {
          return json(res, 400, { error: (e as Error).message, logs: (e as { logs?: string[] }).logs?.slice(-12) ?? [] });
        }
      }
      try {
        const sig = await send(String(body.tx ?? ''));
        invalidate();
        return json(res, 200, { signature: sig, url: explorer('tx', sig) });
      } catch (e) {
        return json(res, 400, { error: (e as Error).message });
      }
    }
    const mw = /^\/api\/me\/([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(p);
    if (mw) {
      if (limited(req, 60)) return json(res, 429, { error: 'too many requests' });
      return json(res, 200, await me(mw[1]));
    }
    if (p === '/api/state') return json(res, 200, publicState(await snapshot()));
    if (p === '/api/wire') return json(res, 200, getWire().slice(0, 100).map((w) => ({ ...w, url: w.tx ? explorer('tx', w.tx) : null })));
    if (p === '/api/audit') {
      const s = await snapshot();
      return json(res, 200, [...s.audit].reverse().map((e) => ({ ...e, outcomeName: OUTCOME[e.outcome], flagNames: flagNames(e.flags), url: explorer('address', e.address) })));
    }
    let m = /^\/api\/startup\/([A-Z0-9]{2,8})$/.exec(p);
    if (m) {
      const s = await snapshot();
      const st = s.startups.find((x) => x.symbol === m![1]);
      if (!st) return json(res, 404, { error: 'no such startup' });
      return json(res, 200, {
        startup: { ...st, evidence: { ...st.evidence, local: evidenceSummary(st.symbol) } },
        trades: s.trades[st.symbol] ?? [],
        campaigns: s.campaigns.filter((c) => c.startup === st.symbol).map((c) => ({ ...c, pitches: pitchesOf(s, c.id) })),
        audit: s.audit.filter((e) => e.startup === st.symbol).reverse().map((e) => ({ ...e, outcomeName: OUTCOME[e.outcome], flagNames: flagNames(e.flags) })),
      });
    }
    m = /^\/api\/evidence\/([A-Z0-9]{2,8})$/.exec(p);
    if (m) {
      const e = loadStored(m[1]);
      if (!e) return json(res, 404, { error: 'no evidence bundle yet' });
      // `bundle` is exactly what was hashed; hash its canonical JSON (sorted keys) to check it against the chain.
      return json(res, 200, e);
    }
    m = /^\/api\/meta\/([A-Z0-9]{2,8})$/.exec(p);
    if (m) {
      // Token metadata JSON (the URI on the mint).
      const s = await snapshot();
      const st = s.startups.find((x) => x.symbol === m![1]);
      if (!st) return json(res, 404, { error: 'no such startup' });
      return json(res, 200, {
        name: `${st.name} (not equity)`,
        symbol: st.symbol,
        description: `${st.pitch}\n\n${TERMS}`,
        external_url: `${config.publicUrl}/s/${st.symbol}`,
        attributes: [
          { trait_type: 'equity', value: 'none' },
          { trait_type: 'founder allocation', value: '0' },
          { trait_type: 'fee', value: '2% of every trade, to the marketing treasury only' },
        ],
      });
    }
    if (p === '/api/quote') {
      const s = await snapshot();
      const st = s.startups.find((x) => x.symbol === url.searchParams.get('startup'));
      if (!st) return json(res, 404, { error: 'no such startup' });
      const x0 = BigInt(st.circulating);
      const usdcIn = url.searchParams.get('usdc');
      const tokens = url.searchParams.get('tokens');
      const str = (o: object) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]));
      if (usdcIn) return json(res, 200, str(quoteBuy(x0, BigInt(usdcIn))));
      if (tokens) return json(res, 200, BigInt(tokens) > x0 ? { error: 'more than circulating' } : str(quoteSell(x0, BigInt(tokens))));
      return json(res, 400, { error: 'usdc or tokens' });
    }
    m = /^\/api\/campaign\/(\d{1,6})$/.exec(p);
    if (m) {
      const id = Number(m[1]);
      const s = await snapshot();
      const c = s.campaigns.find((x) => x.id === id);
      if (!c) return json(res, 404, { error: 'no such campaign' });
      return json(res, 200, {
        ...c,
        pitches: pitchesOf(s, id),
        audit: s.audit.filter((e) => e.campaign === id).map((e) => ({ ...e, outcomeName: OUTCOME[e.outcome], flagNames: flagNames(e.flags) })),
        attributed: (s.trades[c.startup] ?? []).filter((t) => t.campaign === id),
        wire: getWire().filter((w) => w.campaign === id).map((w) => ({ ...w, url: w.tx ? explorer('tx', w.tx) : null })),
      });
    }
    m = /^\/api\/creator\/([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(p);
    if (m) {
      const s = await snapshot();
      const c = s.creators.find((x) => x.wallet === m![1]);
      if (!c) return json(res, 404, { error: 'no such creator' });
      return json(res, 200, {
        creator: c,
        vetting: read<unknown>(`vetting/${c.wallet}.json`, null),
        campaigns: s.campaigns.filter((x) => x.bids.some((b) => b.creator === c.wallet)).map((x) => ({ id: x.id, startup: x.startup, title: x.title, phase: x.phase, won: x.winner === c.wallet, price: x.price, results: x.results })),
      });
    }
    return json(res, 404, { error: 'not found' });
  } catch (e) {
    json(res, (e as { status?: number }).status ?? 500, { error: (e as Error).message });
  }
}

// Public RPC rate limits surface as rejected promises deep inside web3.js; log them rather than exit.
process.on('unhandledRejection', (e) => console.warn('unhandled:', String((e as Error)?.message ?? e).slice(0, 200)));

createServer((req, res) => void route(req, res)).listen(config.port, () => {
  console.log(`Signalfire API on :${config.port} (${config.rpc})`);
  if (config.agents) startAgents();
});
