#!/usr/bin/env bash
# 確認専用の公開入口（demo-preview.cjs）を Cloudflare の一時アドレスで開く／閉じる。2026-12-24 創業者承認。
#   start: 試験用データベースを起動 → 一時アドレスを取る → 確認専用の入口を起動。合言葉は ~/.config/schoolpark-p03b/demo-pass（権限 600）
#   stop : 一時アドレスと入口を閉じる（自分で起動したものだけ。PID を記録してある）
#   status: 動いているか
set -u
R=$(cd "$(dirname "$(readlink -f "$0")")/../.." && pwd); C=/home/aa/SchoolPark3D/claude/CentralHub
S=$HOME/.config/schoolpark-p03b; mkdir -p "$S"; chmod 700 "$S"
LOG=$C/logs/p03b/demo; mkdir -p "$LOG"; PORT=3450; EMU=3460   # EMU: 今の Emu の画面（試験用の写し）。サーバーは EMU+1 も使う
stop() { for f in tunnel tunnel-emu demo; do [ -f "$S/$f.pid" ] && { kill "$(cat "$S/$f.pid")" 2>/dev/null; rm -f "$S/$f.pid"; }; done; rm -f "$S/demo-url" "$S/demo-emu-url"; echo "demo stopped"; }
serve() {
cd "$R"; export PREVIEW_STBLPAY_KEY_FILE="$S/stblpay-sandbox-key"; [ -f "$S/stripe-test-key" ] && export PREVIEW_STRIPE_TEST_KEY_FILE="$S/stripe-test-key"; DEMO_PUBLIC_ORIGIN="$(cat "$S/demo-url")" DEMO_EMU_ORIGIN="$(cat "$S/demo-emu-url" 2>/dev/null)" DEMO_EMU_PORT=$EMU EMU_LOG="$LOG/emu-backend.log" DEMO_PASSWORD_FILE="$S/demo-pass" DEMO_PORT=$PORT DEMO_HTTP_PORT=$((PORT+1)) PREVIEW_PASS2_HAND=1 PREVIEW_PASS2_HAND_AUTO=1 PHASE02_RESTORE_SALES=1 PHASE02_RESTORE_LOG="$LOG/sale_restore.log" env -u NODE_PATH setsid nohup node tools/phase02/demo-preview.cjs > "$LOG/demo.log" 2>&1 < /dev/null &
echo $! > "$S/demo.pid"
for i in $(seq 60); do case "$(curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:$PORT/)" in 200|401) true;; *) false;; esac && break; sleep .5; done
}
emu_tunnel() {   # 今の Emu の画面のための 2 本目。取れなければ、Emu だけ開けないまま続ける
[ -f "$S/tunnel-emu.pid" ] && kill -0 "$(cat "$S/tunnel-emu.pid")" 2>/dev/null && [ -s "$S/demo-emu-url" ] && return
rm -f "$LOG/tunnel-emu.log" "$S/demo-emu-url"
setsid nohup "$HOME/.local/bin/cloudflared" tunnel --no-autoupdate --url "https://127.0.0.1:$EMU" --no-tls-verify > "$LOG/tunnel-emu.log" 2>&1 < /dev/null &
echo $! > "$S/tunnel-emu.pid"
for i in $(seq 60); do U=$(grep -ao 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG/tunnel-emu.log" | head -1); [ -n "$U" ] && { echo "$U" > "$S/demo-emu-url"; return; }; sleep 1; done; echo "emu tunnel NG"
}
case "${1:-status}" in
  stop) stop; exit 0;;
  status) [ -f "$S/demo-url" ] && kill -0 "$(cat "$S/demo.pid" 2>/dev/null)" 2>/dev/null && echo "running $(cat "$S/demo-url")" || echo "not running"; exit 0;;
  restart) [ -f "$S/demo-url" ] && kill -0 "$(cat "$S/tunnel.pid" 2>/dev/null)" 2>/dev/null || { echo "not running"; exit 1; }   # アドレスはそのまま、画面のサーバーだけ起動し直す
    P=$(cat "$S/demo.pid"); kill "$P" 2>/dev/null; while kill -0 "$P" 2>/dev/null; do sleep .2; done; emu_tunnel; serve; echo "demo restarted $(cat "$S/demo-url")"; exit 0;;
  start) ;;
  *) echo "usage: $0 start|stop|status"; exit 1;;
esac
stop >/dev/null; sleep 1; rm -f "$LOG/tunnel.log"
"$C/tools/p03b/test_db.sh" start || exit 1
[ -f "$S/demo-pass" ] || { head -c 24 /dev/urandom | base64 | tr -d '/+=' > "$S/demo-pass"; chmod 600 "$S/demo-pass"; }
# 既定は Cloudflare（速い。ただしクラウド上の AI のブラウザは止められる）。VIA=lhr で localhost.run（どこからでも開けるが、無料版は混むと非常に遅い）
VIA=${VIA:-cloudflare}
if [ "$VIA" = cloudflare ]; then
  setsid nohup "$HOME/.local/bin/cloudflared" tunnel --no-autoupdate --url "https://127.0.0.1:$PORT" --no-tls-verify > "$LOG/tunnel.log" 2>&1 < /dev/null &
  PAT='https://[a-z0-9-]*\.trycloudflare\.com'
else
  setsid nohup ssh -T -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:127.0.0.1:$((PORT+1)) nokey@localhost.run > "$LOG/tunnel.log" 2>&1 < /dev/null &
  PAT='https://[a-z0-9]*\.app\.lhr\.life'
fi
echo $! > "$S/tunnel.pid"
URL=""; for i in $(seq 60); do URL=$(grep -ao "$PAT" "$LOG/tunnel.log" | head -1); [ -n "$URL" ] && break; sleep 1; done
[ -n "$URL" ] || { echo "tunnel NG"; stop; exit 1; }
echo "$URL" > "$S/demo-url"
emu_tunnel
serve
for i in $(seq 40); do case "$(curl -s -o /dev/null -w '%{http_code}' "$URL/")" in 200|401) true;; *) false;; esac && { echo "demo ok $URL"; exit 0; }; sleep 2; done
echo "demo started but the address does not answer yet: $URL"
