#!/usr/bin/env bash
# ══════════════════════════════════════════════════════════════════════
#  RIZO SERVERIDA RELIZ — `.github/workflows/deploy-rizo.yml` SSH orqali
#  chaqiradi (qo'lda ham ishlaydi: repo ildizida `bash deploy/rizo/server-deploy.sh`).
#
#  Repo allaqachon kerakli commit'da turadi (workflow `git checkout` qiladi).
#  Tartib ataylab shunday — xato bo'lsa ishlab turgan tizim TEGILMAY qoladi:
#    1. server va frontend paketlari + build (hali hech narsa almashmagan)
#    2. baza zaxirasi (`npm run db:backup`, S3 bo'lmasa — faqat lokal)
#    3. migratsiyalar
#    4. backend restart + health tekshiruvi
#    5. frontend fayllari almashtiriladi (eng oxirida: yangi frontend
#       eski backendga hech qachon tushmaydi)
#
#  Beepost'ga TEGMAYDI: `server/.env` da `BRAND_NAME=Rizo` bo'lmasa
#  darhol to'xtaydi — skript adashib Beepost serverida ishga tushsa ham.
# ══════════════════════════════════════════════════════════════════════
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WEB_DIR="${RIZO_WEB_DIR:-/var/www/rizo/admin}"
SERVICE="${RIZO_SERVICE:-rizo-api}"
SHA="$(git -C "$ROOT" rev-parse HEAD)"

die() { echo "❌ $*" >&2; exit 1; }

cd "$ROOT/server"
[[ -f .env ]] || die "server/.env topilmadi — avval deploy/rizo/README.md dagi o'rnatishni bajaring."
env_get() {
  grep -E "^$1=" .env | head -n1 | cut -d= -f2- | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
}
[[ "$(env_get BRAND_NAME)" == "Rizo" ]] \
  || die "server/.env da BRAND_NAME=Rizo emas — bu Rizo serveri emasga o'xshaydi. To'xtatildi."
PORT="$(env_get PORT)"
[[ -n "$PORT" ]] || die "server/.env da PORT yo'q."
# Ilova birinchi ishga tushganda superadmin'ni SHU qiymatlardan yaratadi va
# keyin qayta yaratmaydi — bo'sh bo'lsa, bo'sh telefon/parolli superadmin
# qolib ketardi. To'ldirish: deploy/rizo/README.md, 4-qadam.
for key in SUPERADMIN_NAME SUPERADMIN_PHONE_NUMBER SUPERADMIN_PASSWORD; do
  [[ -n "$(env_get "$key")" ]] || die "server/.env da $key bo'sh — avval superadmin ma'lumotlarini kiriting."
done

# package-lock o'zgarmagan bo'lsa `npm ci` (bir necha daqiqa) o'tkazib yuboriladi.
install_deps() {
  local stamp=node_modules/.rizo-lock-sha want
  want="$(sha256sum package-lock.json | cut -d' ' -f1)"
  if [[ -f "$stamp" && "$(cat "$stamp")" == "$want" ]]; then
    echo "   paketlar o'zgarmagan — o'tkazib yuborildi"
  else
    npm ci --no-audit --no-fund "$@"
    echo "$want" > "$stamp"
  fi
}

echo "▶ Reliz: $SHA"

echo "1/5 Build: server"
install_deps --legacy-peer-deps
NODE_OPTIONS='--max-old-space-size=1536' npm run build

echo "1/5 Build: frontend (client-rizo)"
cd "$ROOT/client-rizo"
install_deps
npm run build
echo "$SHA" > dist/.deployed-sha

cd "$ROOT/server"
echo "2/5 Baza zaxirasi"
npm run db:backup

echo "3/5 Migratsiyalar"
npm run migration:run

echo "4/5 Backend restart ($SERVICE)"
sudo systemctl restart "$SERVICE"
ok=""
for _ in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/api/v1/health"; then ok=1; break; fi
  sleep 2
done
if [[ -z "$ok" ]]; then
  sudo journalctl -u "$SERVICE" -n 60 --no-pager || true
  die "Backend 60 soniyada javob bermadi. Frontend ALMASHTIRILMADI."
fi
echo "   backend javob berdi"

echo "5/5 Frontend → $WEB_DIR"
mkdir -p "$WEB_DIR"
rsync -a --delete "$ROOT/client-rizo/dist/" "$WEB_DIR/"

echo "✅ Rizo relizi tayyor: $SHA"
