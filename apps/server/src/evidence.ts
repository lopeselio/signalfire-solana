// Evidence about the team behind a startup token, for investors (Solana RFS: "Discovery and trading for onchain
// startup fundraising").
//
// A bundle is a list of items. Each item is one checkable fact: what it says, the value, the URL it came from and
// when it was fetched. Sources: the GitHub REST API (the founder's claimed login and repository) and Solana devnet
// (the founder's wallet, the token's market). The claim "this repository belongs to this token" is only marked
// verified when the repository contains `signalfire.json` naming the token's mint.
//
// The summary may only cite item ids; every sentence is labelled fact or inference. Sentences that cite nothing, or
// cite ids that don't exist, are dropped. A fact must cite at least one item.
//
// The whole bundle (items, signals, summary and its model, limits) is serialised canonically (sorted keys, no
// whitespace), hashed (sha256) and pinned onchain by a scout with publish_evidence. Anyone can fetch /api/evidence/<SYMBOL>, hash `bundle` and compare.
import { createHash } from 'node:crypto';
import { PublicKey } from '@solana/web3.js';
import { usdc } from '@signalfire/core';
import { config, explorer } from './config.ts';
import { connection } from './chain.ts';
import { EvidenceSummary, write as aiWrite } from './ai.ts';
import { read as readFile, write as writeFile } from './store.ts';
import type { Snapshot } from './snapshot.ts';

export interface Item {
  id: string;
  /** github | chain | market | link */
  source: string;
  label: string;
  value: string | number | boolean | null;
  url: string;
  fetchedAt: string;
}

export interface Sentence {
  text: string;
  kind: 'fact' | 'inference';
  cites: string[];
}

export interface Bundle {
  version: 1;
  startup: string;
  mint: string;
  founder: string;
  github: string;
  repo: string;
  builtAt: string;
  items: Item[];
  /** Plain numbers for sorting and comparing on the discovery page; each one is also an item above. */
  signals: {
    linkVerified: boolean;
    accountAgeDays: number | null;
    repoAgeDays: number | null;
    commits90d: number | null;
    releases: number | null;
    lastReleaseDays: number | null;
    contributors: number | null;
    walletAgeDays: number | null;
    walletTxs: number | null;
  };
  summary: { sentences: Sentence[]; model: string };
  /** What this bundle can't tell you. Always shown with it. */
  limits: string[];
}

export interface Stored {
  bundle: Bundle;
  hash: string;
  uri: string;
  /** The transaction that pinned this hash onchain, once published. */
  tx?: string;
}

const LIMITS = [
  'GitHub data shows public activity only; private work and work under other accounts are not counted.',
  'Commit counts measure activity, not quality or progress.',
  'A wallet’s history shows what it signed on devnet, not who controls it.',
  'The repository link is verified only if the repository names this token’s mint in signalfire.json; otherwise it is the founder’s claim.',
  'The summary is written by an AI from these items only; sentences marked inference are its reading, not a fact.',
];

const DAY = 86_400_000;
const days = (iso: string | null | undefined, now: number): number | null => (iso ? Math.floor((now - Date.parse(iso)) / DAY) : null);

async function gh<T>(path: string): Promise<{ ok: true; data: T; url: string } | { ok: false; status: number; url: string }> {
  const url = `https://api.github.com${path}`;
  const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'signalfire-evidence' };
  if (config.githubToken) headers.authorization = `Bearer ${config.githubToken}`;
  const r = await fetch(url, { headers });
  if (!r.ok) return { ok: false, status: r.status, url };
  return { ok: true, data: (await r.json()) as T, url };
}

/** Commits on the default branch since `since`, counted from the paginated list (capped at 500). */
async function commitCount(repo: string, since: string): Promise<{ count: number; capped: boolean } | null> {
  let count = 0;
  for (let page = 1; page <= 5; page++) {
    const r = await gh<unknown[]>(`/repos/${repo}/commits?since=${since}&per_page=100&page=${page}`);
    if (!r.ok) return page === 1 ? null : { count, capped: false };
    count += r.data.length;
    if (r.data.length < 100) return { count, capped: false };
  }
  return { count, capped: true };
}

export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}
export const hashBundle = (b: Bundle): string => createHash('sha256').update(canonical(b)).digest('hex');

export async function build(snap: Snapshot, symbol: string): Promise<Bundle> {
  const st = snap.startups.find((x) => x.symbol === symbol);
  if (!st) throw new Error(`no startup ${symbol}`);
  const now = Date.now();
  const fetchedAt = new Date(now).toISOString();
  const items: Item[] = [];
  const add = (id: string, source: string, label: string, value: Item['value'], url: string) => items.push({ id, source, label, value, url, fetchedAt });
  const signals: Bundle['signals'] = {
    linkVerified: false,
    accountAgeDays: null,
    repoAgeDays: null,
    commits90d: null,
    releases: null,
    lastReleaseDays: null,
    contributors: null,
    walletAgeDays: null,
    walletTxs: null,
  };

  // --- GitHub: the founder's claimed account and repository
  if (!st.github && !st.repo) add('claims-none', 'github', 'GitHub account or repository claimed by the founder', 'none', explorer('address', st.address));
  if (st.github) {
    const u = await gh<{ login: string; created_at: string; public_repos: number; followers: number }>(`/users/${encodeURIComponent(st.github)}`);
    const page = `https://github.com/${st.github}`;
    if (u.ok) {
      signals.accountAgeDays = days(u.data.created_at, now);
      add('gh-account-created', 'github', `GitHub account ${u.data.login} created`, u.data.created_at.slice(0, 10), page);
      add('gh-public-repos', 'github', 'Public repositories on the account', u.data.public_repos, `${page}?tab=repositories`);
      add('gh-followers', 'github', 'Followers', u.data.followers, page);
    } else {
      add('gh-account-missing', 'github', `GitHub account ${st.github} could not be read (HTTP ${u.status})`, null, page);
    }
  }
  if (st.repo && /^[\w.-]+\/[\w.-]+$/.test(st.repo)) {
    const page = `https://github.com/${st.repo}`;
    const r = await gh<{ created_at: string; pushed_at: string; stargazers_count: number; forks_count: number; license: { spdx_id: string } | null; archived: boolean; owner: { login: string } }>(
      `/repos/${st.repo}`,
    );
    if (r.ok) {
      signals.repoAgeDays = days(r.data.created_at, now);
      add('repo-created', 'github', `Repository ${st.repo} created`, r.data.created_at.slice(0, 10), page);
      add('repo-last-push', 'github', 'Last push to the repository', r.data.pushed_at.slice(0, 10), `${page}/commits`);
      add('repo-stars', 'github', 'Stars', r.data.stargazers_count, `${page}/stargazers`);
      add('repo-forks', 'github', 'Forks', r.data.forks_count, `${page}/forks`);
      add('repo-license', 'github', 'License', r.data.license?.spdx_id ?? 'none', page);
      add('repo-archived', 'github', 'Archived', r.data.archived, page);
      add('repo-owner-is-founder', 'github', `Repository owner is the claimed founder account (${st.github || 'none claimed'})`, r.data.owner.login.toLowerCase() === st.github.toLowerCase(), page);

      const since = new Date(now - 90 * DAY).toISOString();
      const commits = await commitCount(st.repo, since);
      if (commits) {
        signals.commits90d = commits.count;
        add('repo-commits-90d', 'github', `Commits on the default branch in the last 90 days${commits.capped ? ' (at least)' : ''}`, commits.count, `${page}/commits`);
      }
      const rel = await gh<{ tag_name: string; published_at: string | null; draft: boolean }[]>(`/repos/${st.repo}/releases?per_page=100`);
      if (rel.ok) {
        const published = rel.data.filter((x) => !x.draft && x.published_at);
        signals.releases = published.length;
        add('repo-releases', 'github', 'Published releases', published.length, `${page}/releases`);
        if (published[0]) {
          signals.lastReleaseDays = days(published[0].published_at, now);
          add('repo-last-release', 'github', `Latest release ${published[0].tag_name}`, published[0].published_at!.slice(0, 10), `${page}/releases`);
        }
      }
      const contrib = await gh<{ login: string; contributions: number }[]>(`/repos/${st.repo}/contributors?per_page=100`);
      if (contrib.ok) {
        signals.contributors = contrib.data.length;
        add('repo-contributors', 'github', 'Contributors (up to 100 listed)', contrib.data.length, `${page}/graphs/contributors`);
        const total = contrib.data.reduce((a, c) => a + c.contributions, 0);
        const mine = contrib.data.find((c) => c.login.toLowerCase() === st.github.toLowerCase());
        if (total > 0) add('repo-founder-share', 'github', `Share of commits by ${st.github || 'the claimed founder'}`, `${Math.round(((mine?.contributions ?? 0) / total) * 100)}%`, `${page}/graphs/contributors`);
      }
      // The link back: the repository names this token's mint.
      const link = await gh<{ content: string; html_url: string }>(`/repos/${st.repo}/contents/signalfire.json`);
      let verified = false;
      if (link.ok) {
        try {
          const json = JSON.parse(Buffer.from(link.data.content, 'base64').toString('utf8')) as { mint?: string };
          verified = json.mint === st.mint;
        } catch {
          verified = false;
        }
      }
      signals.linkVerified = verified;
      add('link-verified', 'link', `Repository names this token's mint (${st.mint.slice(0, 6)}…) in signalfire.json`, verified, link.ok ? link.data.html_url : `${page}/blob/HEAD/signalfire.json`);
    } else {
      add('repo-missing', 'github', `Repository ${st.repo} could not be read (HTTP ${r.status})`, null, page);
    }
  }

  // --- Chain: the founder's wallet (devnet)
  const founder = new PublicKey(st.founder);
  const sigs = await connection.getSignaturesForAddress(founder, { limit: 1000 });
  signals.walletTxs = sigs.length;
  add('wallet-txs', 'chain', `Transactions signed by or touching the founder wallet${sigs.length === 1000 ? ' (at least)' : ''}`, sigs.length, explorer('address', st.founder));
  const oldest = sigs.at(-1)?.blockTime;
  if (oldest) {
    const iso = new Date(oldest * 1000).toISOString();
    signals.walletAgeDays = days(iso, now);
    add('wallet-oldest-tx', 'chain', `Oldest of those transactions${sigs.length === 1000 ? ' (within the latest 1,000)' : ''}`, iso.slice(0, 10), explorer('tx', sigs.at(-1)!.signature));
  }
  const otherStartups = snap.startups.filter((x) => x.founder === st.founder && x.symbol !== st.symbol).map((x) => x.symbol);
  add('founder-other-tokens', 'chain', 'Other Signalfire tokens launched by the same wallet', otherStartups.join(', ') || 'none', explorer('address', st.founder));

  // --- Market: the token itself
  const mkt = explorer('address', st.address);
  // No founder allocation, checked rather than asserted: minting is switched off for good, and every token that
  // exists sits either in the curve's supply vault or in circulation (bought from the curve).
  const mintInfo = await connection.getParsedAccountInfo(new PublicKey(st.mint));
  const parsed = (mintInfo.value?.data as { parsed?: { info?: { mintAuthority: string | null; supply: string } } } | undefined)?.parsed?.info;
  if (parsed) {
    add('mint-authority', 'chain', 'Mint authority (who could create more tokens)', parsed.mintAuthority ?? 'none: minting is disabled', explorer('address', st.mint));
    const vault = await connection.getTokenAccountBalance(new PublicKey(st.vaults.supply)).then((r) => BigInt(r.value.amount)).catch(() => null);
    if (vault !== null) {
      const accounted = vault + BigInt(st.circulating) === BigInt(parsed.supply);
      add('supply-accounted', 'chain', 'Every token is in the curve vault or was bought from the curve (none set aside for anyone)', accounted, explorer('address', st.vaults.supply));
    }
  }
  add('market-buyers', 'market', 'Wallets that have bought the token', st.buyers, mkt);
  add('market-volume', 'market', 'Traded volume', usdc(BigInt(st.volume)), mkt);
  add('market-treasury', 'market', 'Marketing treasury: fees in / paid to creators', `${usdc(BigInt(st.feesIn))} / ${usdc(BigInt(st.paid))}`, explorer('address', st.vaults.treasury));
  const done = snap.campaigns.filter((c) => c.startup === st.symbol && c.phase === 'completed');
  add('market-campaigns-completed', 'market', 'Marketing campaigns completed', done.length, mkt);

  const bundle: Bundle = {
    version: 1,
    startup: st.symbol,
    mint: st.mint,
    founder: st.founder,
    github: st.github,
    repo: st.repo,
    builtAt: fetchedAt,
    items,
    signals,
    summary: { sentences: [], model: 'none' },
    limits: LIMITS,
  };
  bundle.summary = await summarize(bundle);
  return bundle;
}

function templateSummary(b: Bundle): Sentence[] {
  const out: Sentence[] = [];
  const it = (id: string) => b.items.find((x) => x.id === id);
  if (it('claims-none')) out.push({ text: 'The founder claims no GitHub account or repository, so there is no public code record to check.', kind: 'fact', cites: ['claims-none'] });
  const s = b.signals;
  if (it('gh-account-created')) out.push({ text: `The founder's GitHub account was created on ${it('gh-account-created')!.value}.`, kind: 'fact', cites: ['gh-account-created'] });
  if (s.commits90d !== null) out.push({ text: `The repository had ${s.commits90d} commits on its default branch in the last 90 days.`, kind: 'fact', cites: ['repo-commits-90d'] });
  if (s.releases !== null) out.push({ text: `It has ${s.releases} published release${s.releases === 1 ? '' : 's'}.`, kind: 'fact', cites: ['repo-releases'] });
  out.push({
    text: s.linkVerified ? 'The repository names this token’s mint, so the link between the code and the token is verified.' : 'The repository does not name this token’s mint, so the link between the code and the token is only the founder’s claim.',
    kind: 'fact',
    cites: ['link-verified'].filter((id) => it(id)),
  });
  if (it('mint-authority')?.value === 'none: minting is disabled' && it('supply-accounted')?.value === true)
    out.push({ text: 'No more tokens can be minted, and every existing token is either in the curve’s vault or was bought from it: nothing was set aside for the founder.', kind: 'fact', cites: ['mint-authority', 'supply-accounted'] });
  return out.filter((x) => x.cites.length > 0);
}

async function summarize(b: Bundle): Promise<{ sentences: Sentence[]; model: string }> {
  const ids = new Set(b.items.map((i) => i.id));
  const facts = b.items.map((i) => `${i.id}: ${i.label} = ${JSON.stringify(i.value)}`).join('\n');
  const r = await aiWrite(
    EvidenceSummary,
    'You summarise evidence about the team behind an early-stage startup token for investors. Use ONLY the evidence items given. ' +
      'Write 4 to 7 short sentences. Every sentence lists the ids of the items it rests on in `cites`. ' +
      'Label a sentence `fact` only if it restates what the cited items say; label it `inference` if it interprets them (for example, about pace or commitment). ' +
      'Never speculate beyond the items, never predict price or returns, never recommend buying or selling. If evidence is missing, say what is missing, as a fact citing the item that shows it.',
    `Startup ${b.startup}. Evidence items:\n${facts}`,
    { sentences: templateSummary(b) },
  );
  // Keep only sentences whose citations all exist; a fact must cite something.
  const sentences = r.value.sentences
    .map((x) => ({ ...x, cites: x.cites.filter((c) => ids.has(c)) }))
    .filter((x) => x.cites.length > 0 && x.text.trim().length > 0);
  return { sentences, model: r.model };
}

export const uriFor = (symbol: string): string => `${config.publicUrl}/api/evidence/${symbol}`;
export const loadStored = (symbol: string): Stored | null => readFile<Stored | null>(`evidence/${symbol}.json`, null);
export function store(bundle: Bundle, tx?: string): Stored {
  const stored: Stored = { bundle, hash: hashBundle(bundle), uri: uriFor(bundle.startup), tx };
  writeFile(`evidence/${bundle.startup}.json`, stored);
  return stored;
}
