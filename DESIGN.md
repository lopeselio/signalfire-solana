# Signalfire on Solana — design

## What it answers

Two of Solana's [Requests for Startups](https://solana.com/request-for-startups):

- **Attention tokens for startup distribution** (Farhaj Mayan): a token tied to attention, not ownership, whose
  trading revenue lands in a wallet that can only pay for marketing, spent through a marketplace of vetted creators
  who compete to run campaigns. Starting points: make the lack of equity clear; restrict treasury spending to
  approved marketing; build creator discovery, campaign bidding and attribution together.
- **Discovery and trading for onchain startup fundraising** (Adam Bergeman): help investors judge the team behind an
  early-stage token with founder history, shipped work and repository activity, organised by AI with traceable
  sources and without presenting speculation as fact.

> Community attention becomes a marketing budget the founders can't pocket — and investors can see who's building.

The attention token is **not equity, not a claim on revenue, profits or the treasury, and not a promise of anything**.
It says so in its onchain name (`<Name> (not equity)`), in the metadata, and in the UI. **Devnet only.**

This is a port of Signalfire for NEAR (github.com/lopeselio/signalfire); the rules and integer math are the same.

## Program (`programs/signalfire`, Anchor 0.32)

One program, every account a PDA:

| Account | Seeds | What it holds |
|---|---|---|
| `Config` | `config` | admin (the upgrade authority), quote mint (devnet USDC), scouts, counters |
| `Registry` | `registry` | admitted creator names, for the lookalike rule |
| `Startup` | `startup`, symbol | founder, token mint, constraints, market and treasury ledgers, the holders' council, the latest evidence hash |
| mint | `mint`, startup | the attention token (Token-2022, metadata on the mint, no freeze authority; mint authority removed after the one mint) |
| `supply` / `reserve` / `treasury` | `supply`/`reserve`/`treasury`, startup | token accounts owned by the startup PDA: unsold tokens, the curve's USDC reserve, the marketing treasury's USDC |
| `TradeRing` | `trades`, startup | the last 120 trades (zero-copy), for the price chart |
| `Buyer` | `buyer`, startup, wallet | first buy time, bought, sold, the campaign it counted for |
| `Creator` | `creator`, wallet | name, profile hash, vetting report hash, status, record |
| `Campaign` | `campaign`, id | brief, budget, windows, phase, winner, votes, results, payouts |
| `Bid` | `bid`, campaign, wallet | sealed hash, bond, opening |
| `AuditEntry` | `audit`, index | every payout decision and every admission, forever |

### Token and curve

- 1,000,000 tokens (6 decimals), minted once into `supply` by `open_market`, which then sets the mint authority to
  none. Founders get zero. Token-2022 with the metadata extension: the name ends in "(not equity)".
- Priced in **USDC**. In scaled units (1 micro-USDC = 10¹⁸) the price per raw unit at circulating supply `x` is
  `p(x) = A + B·x` with `A = 10¹⁴`, `B = 10⁴`: 0.0001 USDC per token at launch, 0.0101 at the last token; buying the
  whole curve costs 5,100 USDC. Buyers pay `ceil(cost)`, sellers get `floor(cost)`, so the reserve always covers a
  full buy-back (tests run buy → sell-all and check it).
- Every trade pays **2%** to the startup's **marketing treasury** (fee on the gross spend for buys, on the proceeds
  for sells). Slippage limits: `min_tokens_out`, `min_usdc_out`.

### The marketing treasury and the spend policy

Ledger on `Startup`: `fees_in`, `forfeited`, `available` (free), `committed` (promised to funded campaigns), `paid`,
`bonds_held` (bid bonds, not the startup's money). Money enters as trade fees and forfeited bid bonds. **It leaves
one way: `claim_milestone`**, which anyone may crank, and which pays only:

1. a campaign the **holders voted to fund** (phase `Running`);
2. to the campaign's **winner** (the payee token account must be owned by `campaign.winner`), who must still be an
   admitted creator;
3. at most the winning price in total (`over_cap`), and no single payout above the founder's `max_payout`
   (held, `over_cap`);
4. no more than `payouts_per_hour` payouts per startup per hour (held, `rate_limit`);
5. milestone *k* of 3 only once `ceil(target·k/3)` attributed buyers have arrived.

Every decision becomes an `AuditEntry` with outcome (`paid`, `held:over_cap`, `held:rate_limit`) and flags
(`burst` within 60 s of the previous payout, `new_payee` on a creator's first payout, `over_cap`, `rate_limit`).
Founders only set constraints (`set_constraints`) inside hard limits; nothing a founder signs moves treasury money.

### Creators

`apply_creator(name, profile_hash)` → a scout files `vet_creator(report_hash)`. The scout's AI report is advice; the
**program admits by rule**: the name is free and is not a lookalike of an admitted name (equal after 0→o, 1→l, 3→e,
5→s, or one edit away for names of 4+ letters). Lookalikes are refused and logged with the `lookalike` flag.

### Campaigns: sealed bids, holder vote, attribution

1. The founder posts a brief: title, goal, target (new buyers), budget ≤ `campaign_cap` and ≤ the free treasury,
   commit / reveal / run windows.
2. **Commit**: admitted creators post `sha256("signalfire|bid|<campaign>|<creator base58>|<price>|<pitch hash hex>|<salt>")`
   with a 0.5 USDC bond.
3. **Reveal**: the opening must match; the bond comes back. A bid is credible if
   `budget·min_bid_bps/10⁴ ≤ price ≤ budget`.
4. **Settle** (anyone, passing every bid with its creator): unrevealed bonds go to the treasury; the winner is the
   lowest `price·10⁴/(10⁴+rep_bps)` with `rep_bps = clamp(500·completed − 1000·missed, −2000, 3000)`, ties to the
   earlier commit.
5. **Vote**: one council member, one vote (not token-weighted). Only members who joined *before* the proposal may
   vote; a majority of the council at proposal time funds it (`available → committed`), or rejects it.
6. **Results**: a buy through the campaign's link counts when the buyer is new to this token, spends ≥ 1 USDC, the
   campaign is running, and the buyer isn't the winning creator.
7. **Payouts** as above; the third completes the campaign and updates the creator's record. Past the deadline anyone
   may `expire_campaign`: the unpaid part returns to `available` and the creator records a miss.

**The council**: founded with 1–8 members at launch; anyone holding `min_holder_tokens` in their associated token
account may `join_holders`; anyone may `prune_holder` a member whose balance fell below it.

### Evidence (the fundraising request)

The founder claims a GitHub login and repository (`set_links`). A scout's indexer builds an **evidence bundle**:
each item is a fact with its source URL, the time it was fetched and what it says (GitHub account age, repositories,
commits and releases in the last 90 days, contributors; the founder wallet's onchain history; whether the repository
links back to the token's mint, which proves the claim). An AI summary may only cite item ids, and every sentence is
labelled `fact` or `inference`. The bundle's sha256 and URL are pinned onchain with `publish_evidence`, so anyone can
check the bundle they read is the one published. The discovery page ranks and compares startups by these signals
and by market data, and trades from the same page.

## What the chain does not prove

- That a campaign *caused* its buyers: attribution is "new buyers who came through the link". Sybil buyers cost
  ≥ 1 USDC each plus 2% fees, but are possible.
- That the AI vetting report or evidence summary is wise: the hashes prove what was published, not that it's right;
  neither decides money or admission.
- One holder, one vote is per wallet: a holder can split tokens across wallets (each needs the minimum).
- The program keeps an upgrade authority on devnet (to iterate).

## Mapping from the NEAR version

| NEAR | Solana |
|---|---|
| NEP-141 global FT, whole supply to the hub | Token-2022 mint with metadata, whole supply to a PDA vault, mint authority removed |
| Curve priced in NEAR | Curve priced in devnet USDC (same constants, 1 USDC in place of 1 NEAR) |
| tUSD test stablecoin + fixed 1:3 desk | Circle devnet USDC end to end: fees, treasury, bonds and payouts are all USDC |
| Sputnik DAO per startup, FunctionCall proposal | In-program council, one member one vote, joined-before-proposal rule |
| Function-call keys + agent wallets | Agents are ordinary keypairs; the program's own rules bound what any signer can do |
| NEP-171 NFTs | Not yet ported |
