# Signalfire on Solana

**Community attention becomes a marketing budget the founders can't pocket — and investors can see who's building.**

A startup launches an **attention token** on Solana. People trade it on a bonding curve against USDC. Every trade
pays a 2% fee, and the program sends that fee to one place only: the startup's **marketing treasury**. Vetted
creators compete in **sealed-bid auctions** to run marketing campaigns; the startup's **holders' council** (one
holder, one vote) decides whether to fund the winning bid; the treasury pays the creator in USDC, milestone by
milestone, only as **attributable new buyers** arrive, through a **spend policy** with an onchain audit log. Each
startup page also carries **evidence about the team** (founder history, repository activity, onchain history), every
item linked to its source and pinned onchain by hash.

> The attention token is **not equity**, not a claim on revenue, profits or the treasury, and not a promise of
> anything. Its onchain name says "(not equity)". **Devnet only. No real money anywhere.**

Built for two of Solana's [Requests for Startups](https://solana.com/request-for-startups): *Attention tokens for
startup distribution* and *Discovery and trading for onchain startup fundraising*. A port of
[Signalfire for NEAR](https://github.com/lopeselio/signalfire). Design and trust model: [DESIGN.md](DESIGN.md).

- Program (devnet): [`BZvPMiVk8K3mZdca7pFACWHoy9g2wMAKEwgnMBexZMVF`](https://explorer.solana.com/address/BZvPMiVk8K3mZdca7pFACWHoy9g2wMAKEwgnMBexZMVF?cluster=devnet)

## Status

- [x] Anchor program: launch, curve market, marketing treasury, creators, sealed-bid campaigns, council vote,
      attribution, milestone payouts with spend policy and audit log, evidence pins
- [x] Tests: curve and rule vectors; end-to-end on LiteSVM from launch to the last payout
- [x] Deployed to devnet
- [x] Shared TypeScript core (same math as the program, same vectors)
- [x] Hub initialized on devnet: config [`4CLuFira8MEBNijzPp7EXG99rZLjki4THuWoXJDnfB7J`](https://explorer.solana.com/address/4CLuFira8MEBNijzPp7EXG99rZLjki4THuWoXJDnfB7J?cluster=devnet), quote mint = devnet USDC
- [x] Server: evidence collector (GitHub + chain, hash pinned onchain), agent loop, read-only API, unsigned-transaction builder
- [x] Web app: discover and compare, startup pages with an Evidence tab, trading, council votes, creator applications, launch
- [ ] Sealing and revealing bids from the browser (the demo's creators are agents)
- [ ] Creator badge and campaign receipt NFTs (in the NEAR version)

## Run it

```bash
pnpm install
pnpm --filter @signalfire/server setup        # once: demo startups, agent keys (~/.config/solana/signalfire-agents), small USDC grants
pnpm --filter @signalfire/server start        # API on :8872 with the agent loop (AGENTS=0 for the API alone)
pnpm --filter @signalfire/web build && pnpm --filter @signalfire/web start   # web app on :8871
pnpm --filter @signalfire/server evidence SIGNAL --publish                  # rebuild a startup's evidence and pin its hash
```

The server reads `ANTHROPIC_API_KEY` (or an `ant auth login` profile) for the scout's notes, pitches and evidence
summaries, and falls back to plain templates without it. `GITHUB_TOKEN` raises GitHub's rate limit. Neither is
required. Signing keys live under `~/.config/solana`, never in the repository.

How a transaction works: the browser asks the server for an unsigned transaction (`POST /api/tx`); the server builds
it with your wallet as the only signer, simulates it, and returns it with a plain summary; you check it and your
wallet signs; the server submits the signed bytes (`POST /api/send`). The server never holds a user's key.

## Build and test

```bash
NO_DNA=1 anchor build                                   # IDL and TypeScript types
cd programs/signalfire && ~/.local/share/solana/install/active_release/bin/cargo-build-sbf --arch v3 && cd ../..
cargo test                                              # logic tests + end to end on LiteSVM
pnpm install && pnpm test:core                          # the TypeScript core against the same vectors
```

Rust 1.97.1 (pinned), Anchor 0.32.1, Solana CLI 4.x.

## License

MIT
