#!/usr/bin/env bash
# ============================================================================
# Zaxira nusxani (db-backup-*.sql.gz) haqiqatan tiklab TEKSHIRISH.
# ----------------------------------------------------------------------------
# ⚠️ NEGA (2026-12-03 audit, ops-12): zaxiralar hech qachon sinab
# ko'rilmasdi. Tiklash buyrug'i (`gunzip | psql`) esa xatoda TO'XTAMASDI —
# favqulodda holatda ba'zi jadvallar (masalan kassa tarixi) bo'sh qolib
# ketishi va buni hech kim sezmasligi mumkin edi.
#
# Foydalanish (prod bazasiga TEGMAYDI — alohida bo'sh bazaga tiklaydi):
#   VERIFY_DB_URL=postgres://user:pass@localhost:5432/pcs_restore_check \
#     bash scripts/verify-backup.sh [backups/db-backup-YYYYMMDD-HHMMSS.sql.gz]
#
# Fayl ko'rsatilmasa — backups/ dagi eng yangisi olinadi.
# VERIFY_DB_URL bazasi OLDINDAN yaratilgan va BO'SH bo'lishi kerak
# (masalan: createdb pcs_restore_check). Skript uni o'zi yaratmaydi/o'chirmaydi.
# ============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"

FILE="${1:-}"
if [[ -z "$FILE" ]]; then
  FILE="$(ls -1t "$BACKUP_DIR"/db-backup-*.sql.gz 2>/dev/null | head -n1 || true)"
fi
if [[ -z "$FILE" || ! -f "$FILE" ]]; then
  echo "❌ Zaxira fayli topilmadi (${FILE:-$BACKUP_DIR/db-backup-*.sql.gz})" >&2
  exit 1
fi

if [[ -z "${VERIFY_DB_URL:-}" ]]; then
  echo "❌ VERIFY_DB_URL berilmagan — tekshiruv uchun alohida BO'SH baza kerak." >&2
  exit 1
fi

# Prod bazasiga tasodifan tiklab yubormaslik uchun.
PROD_DB_URL=""
if [[ -f "$ROOT_DIR/.env" ]]; then
  PROD_DB_URL="$(grep -E '^DB_URL=' "$ROOT_DIR/.env" | head -n1 | cut -d= -f2- | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/" || true)"
fi
if [[ -n "$PROD_DB_URL" && "$VERIFY_DB_URL" == "$PROD_DB_URL" ]]; then
  echo "❌ VERIFY_DB_URL asosiy baza bilan bir xil — tekshiruv to'xtatildi." >&2
  exit 1
fi

mask() { echo "$1" | sed -E 's|://[^:]+:[^@]+@|://***:***@|'; }
echo "🔎 Zaxira: $(basename "$FILE") ($(du -h "$FILE" | cut -f1))"
echo "    Tekshiruv bazasi: $(mask "$VERIFY_DB_URL")"

# 1. Arxiv butunmi
gzip -t "$FILE"
echo "✅ gzip arxivi butun"

# 2. Baza bo'shmi (ustiga yozib yubormaslik uchun)
EXISTING="$(psql "$VERIFY_DB_URL" -Atqc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")"
if [[ "$EXISTING" != "0" ]]; then
  echo "❌ Tekshiruv bazasi bo'sh emas ($EXISTING ta jadval). Bo'sh baza bering." >&2
  exit 1
fi

# 3. Tiklash — BIRINCHI XATODA TO'XTAYDI, hammasi bitta tranzaksiyada
gunzip -c "$FILE" | psql "$VERIFY_DB_URL" -q -v ON_ERROR_STOP=1 --single-transaction >/dev/null
echo "✅ Tiklash xatosiz tugadi"

# 4. Asosiy jadvallar bo'sh emasmi
FAILED=0
for T in users cash_box cashbox_history '"order"' typeorm_migrations; do
  N="$(psql "$VERIFY_DB_URL" -Atqc "SELECT count(*) FROM $T" 2>/dev/null || echo "XATO")"
  printf '    %-18s %s\n' "$T" "$N"
  if [[ "$N" == "XATO" || "$N" == "0" ]]; then
    FAILED=1
  fi
done
if [[ "$FAILED" != "0" ]]; then
  echo "❌ Ba'zi asosiy jadvallar yo'q yoki bo'sh — zaxira TO'LIQ EMAS." >&2
  exit 1
fi

echo "✅ Zaxira tiklanadi va asosiy jadvallar to'liq."
echo "   Tekshiruv bazasini tozalash: dropdb (yoki DROP DATABASE) — qo'lda."
