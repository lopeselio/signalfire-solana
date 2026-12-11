// One-time: initialize the hub on devnet (config + registry, quote mint = Circle devnet USDC) and register a scout.
// Signs with the local CLI wallet, which is the program's upgrade authority. The scout's key is created outside the
// repo at ~/.config/solana/signalfire-scout.json.
import { Wallet } from "@coral-xyz/anchor";
import { Connection, Keypair, SystemProgram } from "@solana/web3.js";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DEVNET_USDC, PROGRAM_ID, pdas, program } from "@signalfire/sdk";

const RPC = process.env.RPC_URL ?? "https://api.devnet.solana.com";
const load = (p: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
const admin = load(join(homedir(), ".config/solana/id.json"));
const scoutPath = join(homedir(), ".config/solana/signalfire-scout.json");
if (!existsSync(scoutPath)) writeFileSync(scoutPath, JSON.stringify(Array.from(Keypair.generate().secretKey)), { mode: 0o600 });
const scout = load(scoutPath);

const connection = new Connection(RPC, "confirmed");
const sf = program(connection, new Wallet(admin));

const existing = await sf.account.config.fetchNullable(pdas.config());
if (!existing) {
  const sig = await sf.methods
    .initialize()
    .accountsPartial({
      admin: admin.publicKey,
      config: pdas.config(),
      registry: pdas.registry(),
      quoteMint: DEVNET_USDC,
      program: PROGRAM_ID,
      programData: pdas.programData(),
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  console.log("initialized", sig);
}
const config = await sf.account.config.fetch(pdas.config());
if (!config.scouts.some((s) => s.equals(scout.publicKey))) {
  const sig = await sf.methods.setScout(scout.publicKey, true).accountsPartial({ admin: admin.publicKey, config: pdas.config() }).rpc();
  console.log("scout added", sig);
}
const after = await sf.account.config.fetch(pdas.config());
console.log({
  config: pdas.config().toBase58(),
  admin: after.admin.toBase58(),
  quoteMint: after.quoteMint.toBase58(),
  scouts: after.scouts.map((s) => s.toBase58()),
});
