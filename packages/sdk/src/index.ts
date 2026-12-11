// The program's IDL, its addresses and account helpers, for the server, scripts and the web app.
// Anchor's TS client is web3.js-based; web3.js types stay inside this package and its callers' chain modules.
import { AnchorProvider, Program, type Wallet } from "@coral-xyz/anchor";
import { getAssociatedTokenAddressSync, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Connection, PublicKey } from "@solana/web3.js";
import idl from "./idl.json" with { type: "json" };
import type { Signalfire } from "./types";

export type { Signalfire };
export { idl };
export const PROGRAM_ID = new PublicKey(idl.address);
/** Circle's devnet USDC. */
export const DEVNET_USDC = new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
export { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID };

const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
const u64 = (n: number | bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};
const pda = (...seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];

export const pdas = {
  config: () => pda(Buffer.from("config")),
  registry: () => pda(Buffer.from("registry")),
  startup: (symbol: string) => pda(Buffer.from("startup"), Buffer.from(symbol)),
  mint: (startup: PublicKey) => pda(Buffer.from("mint"), startup.toBuffer()),
  supply: (startup: PublicKey) => pda(Buffer.from("supply"), startup.toBuffer()),
  reserve: (startup: PublicKey) => pda(Buffer.from("reserve"), startup.toBuffer()),
  treasury: (startup: PublicKey) => pda(Buffer.from("treasury"), startup.toBuffer()),
  trades: (startup: PublicKey) => pda(Buffer.from("trades"), startup.toBuffer()),
  buyer: (startup: PublicKey, wallet: PublicKey) => pda(Buffer.from("buyer"), startup.toBuffer(), wallet.toBuffer()),
  creator: (wallet: PublicKey) => pda(Buffer.from("creator"), wallet.toBuffer()),
  campaign: (id: number) => pda(Buffer.from("campaign"), u32(id)),
  bid: (campaign: number, wallet: PublicKey) => pda(Buffer.from("bid"), u32(campaign), wallet.toBuffer()),
  audit: (index: number | bigint) => pda(Buffer.from("audit"), u64(index)),
  programData: () =>
    PublicKey.findProgramAddressSync([PROGRAM_ID.toBuffer()], new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111"))[0],
};

export const tokenAta = (owner: PublicKey, mint: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true, TOKEN_2022_PROGRAM_ID);
export const quoteAta = (owner: PublicKey, quote: PublicKey, quoteProgram = TOKEN_PROGRAM_ID) =>
  getAssociatedTokenAddressSync(quote, owner, true, quoteProgram);

export function program(connection: Connection, wallet: Wallet): Program<Signalfire> {
  return new Program<Signalfire>(idl as Signalfire, new AnchorProvider(connection, wallet, { commitment: "confirmed" }));
}

/** A read-only client (no signer). */
export function reader(connection: Connection): Program<Signalfire> {
  const wallet = { publicKey: PublicKey.default, signTransaction: async () => { throw new Error("read-only"); }, signAllTransactions: async () => { throw new Error("read-only"); } } as unknown as Wallet;
  return program(connection, wallet);
}

export const PHASES = ["bidding", "voting", "running", "completed", "expired", "rejected", "noWinner"] as const;
export type PhaseName = (typeof PHASES)[number];
/** Anchor decodes enums as `{ running: {} }`. */
export const phaseOf = (p: object): PhaseName => Object.keys(p)[0] as PhaseName;
export const statusOf = (s: object): "applied" | "admitted" | "refused" | "revoked" => Object.keys(s)[0] as never;
