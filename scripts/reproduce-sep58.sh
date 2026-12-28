#!/usr/bin/env bash
# Rebuild the parallel testnet artifact. No wallet, key or ledger writes.
set -euo pipefail
image=docker.io/stellar/stellar-cli@sha256:e52b73bd1ddd4509663ce0ce9f962801361076af62e6a474dab2f271f49c6ca5
uri=https://github.com/OmarQV/Stroopline/archive/2b4630a52a1e4d1147f010037fd482f1da96c3c5.tar.gz
source_hash=d90335904f58d68bc09a3ddd924440233b5ab47697e6e111dbb2232986174100
expected=13d1ad61c7ad7fff8d848bb19a1866cd0057aa0ee11c8e0e242af8e14a59301b
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
if [[ $# -gt 0 ]]; then
  cp -- "$1" "$work/source.tar.gz"
else
  curl --fail --silent --show-error --location --proto '=https' "$uri" -o "$work/source.tar.gz"
fi
cd "$work"
echo "$source_hash  source.tar.gz" | sha256sum --check
mkdir source
tar -xzf source.tar.gz -C source --strip-components=1
docker run --rm --platform linux/amd64 -u "$(id -u):$(id -g)" -v "$PWD/source:/source" -w /source \
  -e RUSTUP_TOOLCHAIN=1.100.1-x86_64-unknown-linux-gnu -e CARGO_BUILD_JOBS=2 \
  "$image" contract build --manifest-path=contracts/case-registry/Cargo.toml --locked --optimize \
  --meta bldimg="$image" --meta bldopt=--manifest-path=contracts/case-registry/Cargo.toml \
  --meta bldopt=--locked --meta bldopt=--optimize --meta source_uri="$uri" --meta source_sha256="$source_hash"
wasm=source/contracts/case-registry/target/wasm32v1-none/release/case_registry.wasm
echo "$expected  $wasm" | sha256sum --check
echo "Reproduced $expected"
