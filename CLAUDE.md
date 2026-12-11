# Signalfire on Solana — agent notes

- Design source of truth: DESIGN.md. Port of github.com/lopeselio/signalfire (NEAR); keep the rules and integer math
  identical in programs/signalfire (curve.rs, rules.rs) and packages/core (shared vectors in both test suites).
- Answers solana.com/request-for-startups: "Attention tokens for startup distribution" and "Discovery and trading
  for onchain startup fundraising".
- Devnet only. Quote mint = Circle devnet USDC (4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU) in the deployed hub;
  tests use a local stand-in mint.
- Treasury money leaves only through `claim_milestone`. Never add an instruction that moves a startup's treasury or
  reserve anywhere else, and never give the founder a way to.
- The AI never decides money, admission or a winner; the program does.
- The attention token is not equity and not a claim on revenue: keep that wording in the token name, metadata and UI.
- Build: `NO_DNA=1 anchor build` (IDL + types), then the deployable binary with the CLI's own build tool for SBPF v3
  (devnet rejects the default target): `pnpm build:program`, i.e.
  `~/.local/share/solana/install/active_release/bin/cargo-build-sbf --arch v3` in programs/signalfire. (A wrapper on
  PATH at ~/.local/bin/cargo-build-sbf forces platform-tools v1.52, which has no v3 target: bypass it.)
  Devnet program: BZvPMiVk8K3mZdca7pFACWHoy9g2wMAKEwgnMBexZMVF (upgrade authority = the local CLI wallet). Tests: `cargo test` (logic in programs/signalfire, end to end on LiteSVM in tests/;
  run `anchor build` first). Rust is pinned to 1.97.1 (rust-toolchain.toml) because LiteSVM 0.18 needs it.
  Cargo.lock pins five8 1.0 to five8_core 1.0 (solana-keypair 3.1.2 needs it); keep that if the lock is regenerated.
- Keys live in ~/.config/solana, never in the repo.
- Commits: no Co-Authored-By or other AI attribution lines; small granular commits. After the first push every change
  goes on a branch, through a PR, rebase-merged.
- Local ports 8871–8879 for this project.
