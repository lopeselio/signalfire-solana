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
- [ ] Server: agents, evidence indexer, API
- [ ] Web app: startup pages, evidence tab, discovery and compare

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
