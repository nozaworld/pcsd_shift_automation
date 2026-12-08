#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

out_dir=crates/plan/pkg
cargo build -p plan --release --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir "$out_dir" --out-name plan \
  target/wasm32-unknown-unknown/release/plan.wasm

node -e '
const { readFileSync, writeFileSync } = require("node:fs");
const dir = process.argv[1];
const base64 = readFileSync(`${dir}/plan_bg.wasm`).toString("base64");
writeFileSync(`${dir}/plan_wasm.js`, `export const wasmBase64 = "${base64}";\n`);
writeFileSync(`${dir}/plan_wasm.d.ts`, "export declare const wasmBase64: string;\n");
' "$out_dir"
