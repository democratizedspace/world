#!/usr/bin/env bash
# Run the existing npm test stages once, with Node's built-in V8 LCOV reporter.
set -euo pipefail
out="${1:-.build/coverage}"
mkdir -p "$out"
npm run validate:design 2>&1 | tee "$out/design.log"
npm run validate:release 2>&1 | tee "$out/release.log"
node --test --experimental-test-coverage \
  --test-coverage-include='web/**/*.{js,mjs}' \
  --test-coverage-include='scripts/**/*.{js,mjs}' \
  --test-coverage-include='src/**/*.{js,mjs}' \
  --test-coverage-exclude='scripts/test-lfs.mjs' \
  --test-coverage-include-all \
  --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=lcov --test-reporter-destination="$out/coverage.lcov" \
  tests/*.test.mjs 2>&1 | tee "$out/node-tests.log"
node tests/node-coverage/check.mjs "$out/coverage.lcov" 2>&1 | tee "$out/coverage-summary.log"
