#!/usr/bin/env bash
# Rizo superadmin ma'lumotlarini ~/rizo/server/.env ga yozadi. Parol ekranga chiqmaydi.
# Ishlatish (kompyuterdan): ssh -t ubuntu@<server-ip> 'bash ~/rizo/deploy/rizo/set-superadmin.sh'
set -euo pipefail
ENV="$HOME/rizo/server/.env"
read -rp "Superadmin ismi: " N
read -rp "Superadmin telefoni (+998XXXXXXXXX): " P
[[ "$P" =~ ^\+998[0-9]{9}$ ]] || { echo "❌ Telefon +998XXXXXXXXX ko'rinishida bo'lsin"; exit 1; }
read -rsp "Superadmin paroli (kamida 8 belgi): " W; echo
read -rsp "Parolni takrorlang: " W2; echo
[ "$W" = "$W2" ] || { echo "❌ Parollar mos emas"; exit 1; }
[ ${#W} -ge 8 ] || { echo "❌ Parol kamida 8 belgi bo'lsin"; exit 1; }
N="$N" P="$P" W="$W" python3 - "$ENV" <<'PY'
import os, re, sys

path = sys.argv[1]
text = open(path).read()


def quote(value):
    # dotenv: ' va ` ichidagisi aynan o'qiladi; " ichida \n almashtiriladi,
    # shuning uchun u oxirgi tanlov.
    for q in ("'", "`", '"'):
        if q not in value and not (q == '"' and "\\" in value):
            return q + value + q
    sys.exit("❌ Parolda ' ` \" belgilarining hammasi birga bo'lmasin")


for key, env in (
    ("SUPERADMIN_NAME", "N"),
    ("SUPERADMIN_PHONE_NUMBER", "P"),
    ("SUPERADMIN_PASSWORD", "W"),
):
    value = quote(os.environ[env])
    text = re.sub(rf"^{key}=.*$", lambda m, k=key, v=value: f"{k}={v}", text, flags=re.M)
open(path, "w").write(text)
PY
echo "✅ Superadmin ma'lumotlari yozildi."
