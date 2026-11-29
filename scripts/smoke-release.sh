#!/usr/bin/env bash
set -euo pipefail
workspace="$(mktemp -d)"
server_pid=''
cleanup() {
  if [[ -n "$server_pid" ]]; then kill "$server_pid" 2>/dev/null || true; fi
  rm -rf "$workspace"
}
trap cleanup EXIT
tar -xzf "$1" -C "$workspace"
cd "$workspace"
npm ci --omit=dev
port="$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
env -u SUPABASE_URL -u SUPABASE_PUBLISHABLE_KEY -u NEXT_PUBLIC_SUPABASE_URL -u NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
  node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port "$port" >"$workspace/server.log" 2>&1 &
server_pid=$!
for ((attempt=0; attempt<40; attempt++)); do
  if curl -fsS "http://127.0.0.1:$port/api/health/live" 2>/dev/null | grep -q '"status":"ok"'; then
    code="$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/api/health/ready")"
    test "$code" = 503
    curl -fsS "http://127.0.0.1:$port/" -o "$workspace/home.html"
    grep -q 'Học từ mới theo nhịp của bạn' "$workspace/home.html"
    echo 'Release archive served home, live returned 200, ready returned 503 without DB configuration'
    exit 0
  fi
  sleep 0.25
done
cat "$workspace/server.log"
exit 1
