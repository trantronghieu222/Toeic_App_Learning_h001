#!/usr/bin/env bash
set -euo pipefail
artifact="${1:-/tmp/toeic-mvp.tar.gz}"
test -s .next/BUILD_ID
test -s .next/required-server-files.json
test -s .next/server/app-paths-manifest.json
files=(.next package.json package-lock.json next.config.ts)
if [[ -d public ]]; then files+=(public); fi
tar --exclude=.next/cache --exclude=.next/dev --exclude=.next/trace --exclude=.next/trace-build -czf "$artifact" "${files[@]}"
printf '%s\n' "$artifact"
