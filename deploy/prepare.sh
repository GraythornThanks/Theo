#!/bin/sh
# Run on Linux with the same architecture as the target Docker host.
set -eu
cd "$(dirname "$0")/.."
pnpm install --frozen-lockfile
pnpm build
mkdir -p deploy/wheels
uv export --project server --frozen --no-dev --no-emit-project \
    --output-file deploy/wheels/requirements.txt > /dev/null
python3 -m pip download --require-hashes --only-binary=:all: --no-deps \
    --python-version 3.12 --dest deploy/wheels -r deploy/wheels/requirements.txt
