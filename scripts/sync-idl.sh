#!/bin/sh
# Copies the IDL and TS types from `anchor build` into the SDK package. Run after every program change.
set -e
cd "$(dirname "$0")/.."
cp target/idl/signalfire.json packages/sdk/src/idl.json
cp target/types/signalfire.ts packages/sdk/src/types.ts
echo "synced IDL and types into packages/sdk"
