#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
preview_config_dir="${PREVIEW_CONFIG_DIR:-/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215}"
if [[ -z "${GOOGLE_APPLICATION_CREDENTIALS:-}" && -z "${FIREBASE_SERVICE_ACCOUNT:-}" && -f "$preview_config_dir/preview-auth.env" ]]; then
  cred_path="$(awk -F= '/^GOOGLE_APPLICATION_CREDENTIALS=/{print substr($0, index($0,$2)); exit}' "$preview_config_dir/preview-auth.env")"
  if [[ -n "$cred_path" && -f "$cred_path" ]]; then
    export GOOGLE_APPLICATION_CREDENTIALS="$cred_path"
  fi
fi
export PREVIEW_TLS_KEY="${PREVIEW_TLS_KEY:-$preview_config_dir/preview-key.pem}"
export PREVIEW_TLS_CERT="${PREVIEW_TLS_CERT:-$preview_config_dir/preview-cert.pem}"
export PREVIEW_STRIPE_TEST_KEY_FILE="${PREVIEW_STRIPE_TEST_KEY_FILE:-$preview_config_dir/stripe-test-key}"
export PREVIEW_STBLPAY_KEY_FILE="${PREVIEW_STBLPAY_KEY_FILE:-$HOME/.config/schoolpark-p03b/stblpay-sandbox-key}"
export PREVIEW_HOST="${PREVIEW_HOST:-127.0.0.1}"
# 2026-12-19 founder approved: a first-time Google account may be registered in production Firebase Auth (emusch-2a111)
export PREVIEW_GOOGLE_LINK="${PREVIEW_GOOGLE_LINK:-1}"
export PREVIEW_PORT="${PREVIEW_PORT:-3443}"
exec node tools/phase02/protected-preview.cjs
