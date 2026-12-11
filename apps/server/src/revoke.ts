// pnpm revoke <creator-name> — admin only: revoke a creator; its name leaves the registry.
import { pdas } from '@signalfire/sdk';
import { as, operator } from './chain.ts';
import { load } from './snapshot.ts';
import { addWire } from './store.ts';
import { PublicKey } from '@solana/web3.js';

const name = process.argv[2];
if (!name || !operator) throw new Error('usage: pnpm revoke <creator-name> (signs with the admin key)');
const s = await load();
const c = s.creators.find((x) => x.name === name && x.status === 'admitted');
if (!c) throw new Error(`no admitted creator named ${name}`);
const tx = await as(operator)
  .methods.revokeCreator()
  .accountsPartial({ admin: operator.publicKey, config: pdas.config(), registry: pdas.registry(), creator: pdas.creator(new PublicKey(c.wallet)) })
  .rpc();
addWire({ who: 'Admin', what: `revoked creator "${name}"; the name leaves the registry`, tx, kind: 'revoke' });
console.log('revoked', name, tx);
