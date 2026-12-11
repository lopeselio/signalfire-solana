// pnpm evidence <SYMBOL> [--publish]
// Builds the evidence bundle for a startup, stores it under DATA_DIR, and with --publish pins its hash onchain as the
// scout (publish_evidence). Prints the hash and the transaction.
import { pdas } from '@signalfire/sdk';
import { as, scout } from './chain.ts';
import { build, store, uriFor } from './evidence.ts';
import { load } from './snapshot.ts';

const symbol = process.argv[2];
if (!symbol) throw new Error('usage: pnpm evidence <SYMBOL> [--publish]');
const snap = await load();
const bundle = await build(snap, symbol);
let stored = store(bundle);
console.log(`${bundle.items.length} items, summary by ${bundle.summary.model}, hash ${stored.hash}`);
for (const s of bundle.summary.sentences) console.log(`  [${s.kind}] ${s.text}  (${s.cites.join(', ')})`);
if (process.argv.includes('--publish')) {
  if (!scout) throw new Error('no scout key');
  const st = snap.startups.find((x) => x.symbol === symbol)!;
  const tx = await as(scout)
    .methods.publishEvidence(Array.from(Buffer.from(stored.hash, 'hex')), uriFor(symbol))
    .accountsPartial({ scout: scout.publicKey, config: pdas.config(), startup: pdas.startup(st.symbol) })
    .rpc();
  stored = store(bundle, tx);
  console.log(`published: ${tx}`);
}
