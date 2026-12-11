// pnpm setup — idempotent demo setup on devnet, signed by the operator (the local CLI wallet).
//   1. agent keys under AGENTS_DIR (outside the repo)
//   2. a little SOL for each agent's fees and rent
//   3. the demo startups: launch (Token-2022 mint with metadata) and open the market (whole supply to the curve)
//   4. if the operator holds devnet USDC: USDC for the agents (bonds, first buys)
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { pdas, quoteAta, TOKEN_2022_PROGRAM_ID } from '@signalfire/sdk';
import { usdc } from '@signalfire/core';
import { as, connection, operator, scout, solBalance, tokenBalance } from './chain.ts';
import { config } from './config.ts';
import { CREATORS, DEMO_STARTUPS, FAN_COUNT, HOLDERS, IMPOSTOR, agentKey, fanKey } from './personas.ts';

if (!operator) throw new Error(`no operator key at ${config.keys.operator}`);
if (!scout) throw new Error(`no scout key at ${config.keys.scout}; run pnpm init:devnet first`);
const op = operator;

const want: { name: string; key: PublicKey; sol: number; usdc: bigint }[] = [
  { name: 'scout', key: scout.publicKey, sol: 0.2, usdc: 0n },
  ...[...CREATORS, IMPOSTOR].map((c) => ({ name: c.key, key: agentKey(c.key, true)!.publicKey, sol: 0.05, usdc: 1_500_000n })),
  ...HOLDERS.map((h) => ({ name: h.key, key: agentKey(h.key, true)!.publicKey, sol: 0.03, usdc: 200_000n })),
  ...Array.from({ length: FAN_COUNT }, (_, i) => ({ name: fanKey(i), key: agentKey(fanKey(i), true)!.publicKey, sol: 0.03, usdc: 1_050_000n })),
];

// SOL top-ups, batched.
const solTx = new Transaction();
for (const w of want) {
  const have = await solBalance(w.key);
  const need = Math.round(w.sol * LAMPORTS_PER_SOL) - have;
  if (need > 0.005 * LAMPORTS_PER_SOL) solTx.add(SystemProgram.transfer({ fromPubkey: op.publicKey, toPubkey: w.key, lamports: need }));
}
for (let i = 0; i < solTx.instructions.length; i += 18) {
  const t = new Transaction().add(...solTx.instructions.slice(i, i + 18));
  console.log('SOL top-up', await sendAndConfirmTransaction(connection, t, [op]));
}

// The demo startups.
const sf = as(op);
const holderKeys = HOLDERS.map((h) => agentKey(h.key)!.publicKey);
for (const d of DEMO_STARTUPS) {
  const startup = pdas.startup(d.symbol);
  const mint = pdas.mint(startup);
  let st = await sf.account.startup.fetchNullable(startup);
  if (!st) {
    const tx = await sf.methods
      .launchStartup(d.symbol, d.name, d.pitch, `${config.publicUrl}/api/meta/${d.symbol}`, d.github, d.repo, holderKeys, null)
      .accountsPartial({ founder: op.publicKey, config: pdas.config(), startup, mint, trades: pdas.trades(startup), tokenProgram: TOKEN_2022_PROGRAM_ID, systemProgram: SystemProgram.programId })
      .rpc();
    console.log(`launched ${d.symbol}`, tx);
    st = await sf.account.startup.fetch(startup);
  }
  if (!st.open) {
    const cfg = await sf.account.config.fetch(pdas.config());
    const tx = await sf.methods
      .openMarket()
      .accountsPartial({
        founder: op.publicKey, config: pdas.config(), startup, mint, quoteMint: cfg.quoteMint,
        supply: pdas.supply(startup), reserve: pdas.reserve(startup), treasury: pdas.treasury(startup),
        tokenProgram: TOKEN_2022_PROGRAM_ID, quoteTokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
      })
      .rpc();
    console.log(`opened ${d.symbol}`, tx);
  }
  console.log(`${d.symbol}: startup ${startup.toBase58()} mint ${mint.toBase58()}`);
}

// USDC for the agents, if the operator has some.
const cfg = await sf.account.config.fetch(pdas.config());
const opAta = quoteAta(op.publicKey, cfg.quoteMint);
const have = await tokenBalance(opAta);
const plan: { w: (typeof want)[number]; amount: bigint }[] = [];
for (const w of want.filter((x) => x.usdc > 0n)) {
  const bal = await tokenBalance(quoteAta(w.key, cfg.quoteMint));
  if (bal < w.usdc) plan.push({ w, amount: w.usdc - bal });
}
const total = plan.reduce((a, p) => a + p.amount, 0n);
console.log(`operator USDC: ${usdc(have)}; agents need ${usdc(total)} more`);
if (total > 0n && have >= total) {
  for (let i = 0; i < plan.length; i += 6) {
    const t = new Transaction();
    for (const { w, amount } of plan.slice(i, i + 6)) {
      const to = quoteAta(w.key, cfg.quoteMint);
      t.add(createAssociatedTokenAccountIdempotentInstruction(op.publicKey, to, w.key, cfg.quoteMint));
      t.add(createTransferCheckedInstruction(opAta, cfg.quoteMint, to, op.publicKey, amount, 6));
    }
    console.log('USDC to agents', await sendAndConfirmTransaction(connection, t, [op]));
  }
} else if (total > 0n) {
  console.log(`Not enough devnet USDC yet: request it at https://faucet.circle.com (Solana devnet) for ${op.publicKey.toBase58()}, then run pnpm setup again.`);
}
console.log('operator SOL left:', (await solBalance(op.publicKey)) / LAMPORTS_PER_SOL);
