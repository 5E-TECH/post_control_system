# Rizo serveri — o'rnatish va reliz

Rizo — Beepost bilan **bitta kod**, alohida server va alohida baza
(qoidalar: [`docs/BEEPOST-RIZO-QOIDALARI.md`](../../docs/BEEPOST-RIZO-QOIDALARI.md)).

| Qism | Rizo serverida |
|---|---|
| Backend | `server/` (umumiy), `.env` da `BRAND_NAME=Rizo`, systemd `rizo-api` |
| Frontend | `client-rizo/` → `/var/www/rizo/admin/` (nginx) |
| Baza | Postgres, shu serverda, **bo'shdan** (`npm run db:init-fresh`) |
| Reliz | GitHub Actions → «Rizo deploy (qo'lda)» → ref tanlanadi |

Beepost'ning `deploy.yml` i (main'ga push → Beepost serveri) bunga **tegmaydi**:
boshqa secretlar, boshqa server. `server-deploy.sh` esa `.env` da
`BRAND_NAME=Rizo` bo'lmasa ishlamaydi — adashib Beepost serverida ham.

---

## Server talablari

- Ubuntu 22.04 / 24.04 LTS, **2 vCPU, 4 GB RAM, 60–80 GB SSD** (frontend
  serverda yig'iladi — 2 GB RAM'da qotadi).
- Domen (yoki subdomen) A yozuvi server IP'siga qaragan.
- SSH kalit bilan kirish (parolsiz). Quyida foydalanuvchi `ubuntu`, kod
  `~/rizo` da deb olingan; boshqacha bo'lsa `rizo-api.service` dagi
  `User` / `WorkingDirectory` ni moslang.

## Bir martalik o'rnatish

### 1. Paketlar

```bash
sudo apt update && sudo apt -y upgrade
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git postgresql postgresql-contrib nginx certbot python3-certbot-nginx rsync ffmpeg
```

### 2. Baza

```bash
sudo -u postgres createuser --pwprompt rizo      # parolni o'zingiz kiritasiz
sudo -u postgres createdb -O rizo rizo
sudo -u postgres psql -d rizo -c 'CREATE EXTENSION IF NOT EXISTS "uuid-ossp"'
```

### 3. Kod

Repo public — token kerak emas.

```bash
git clone https://github.com/5E-TECH/post_control_system.git ~/rizo
```

### 4. `server/.env`

`~/rizo/server/.env` — **faqat serverda**, repoga tushmaydi. Kalitlarni
serverning o'zida yarating: `openssl rand -hex 32`.

```dotenv
PORT=3000
DB_URL=postgres://rizo:<baza paroli>@localhost:5432/rizo
BRAND_NAME=Rizo

# Bo'sh qoldiring — pastdagi set-superadmin.sh to'ldiradi.
SUPERADMIN_NAME=
SUPERADMIN_PHONE_NUMBER=
SUPERADMIN_PASSWORD=

ACCESS_TOKEN_KEY=<openssl rand -hex 32>
ACCESS_TOKEN_TIME=1d
REFRESH_TOKEN_KEY=<openssl rand -hex 32>
REFRESH_TOKEN_TIME=7d

HOST_URL=https://<rizo-domen>
WEB_APP_URL=https://<rizo-domen>/admin/bot

# Hamkor (marketplace/Elchi) sirlarini bazada shifrlash kaliti.
# ⚠️ Zaxirada saqlang: yo'qolsa shifrlangan sirlar o'qilmaydi.
SECRET_ENC_KEY=<openssl rand -hex 32>

# Qo'shimcha xarajat isboti — deploy papkasidan TASHQARIDA.
UPLOAD_ROOT=/home/ubuntu/rizo-data/uploads
FFMPEG_PATH=/usr/bin/ffmpeg

# Telegram: Rizo'ning O'Z botlari yaratilguncha o'chiq (pastga qarang).
BOTS_ENABLED=false
BOTS_DISABLED_ACK=i-know

# Bo'sh — zaxira faqat lokal (server/backups, oxirgi 3 tasi).
S3_BACKUP_BUCKET=

# Loyiha flaglari (docs/BEEPOST-RIZO-QOIDALARI.md).
# Admin bergan parol bilan birinchi kirishda yangi parol majburiy.
FEATURE_FORCE_PASSWORD_CHANGE=true
```

```bash
mkdir -p ~/rizo-data/uploads
chmod 600 ~/rizo/server/.env
```

Superadmin — egasi **o'z kompyuteridan** kiritadi (parol ekranga ham,
boshqa hech kimga ham chiqmaydi):

```bash
ssh -t ubuntu@<server-ip> 'bash ~/rizo/deploy/rizo/set-superadmin.sh'
```

⚠️ Ilova superadmin'ni BIRINCHI ishga tushishda shu qiymatlardan yaratadi
va keyin qayta yaratmaydi. Shuning uchun `server-deploy.sh` ular bo'sh
bo'lsa ishlamaydi.

### 5. Bazani noldan ko'tarish

```bash
cd ~/rizo/server
npm ci --legacy-peer-deps
npm run db:init-fresh
```

Bo'sh bazada: sxema, 14 viloyat + 207 tuman (rasmiy SOATO kodlari bilan),
barcha migratsiyalar. Bazada bitta jadval bo'lsa ham hech narsa qilmaydi.
Superadmin va asosiy kassa ilova birinchi ishga tushganda yaratiladi.

### 6. Backend xizmati

```bash
sudo cp ~/rizo/deploy/rizo/rizo-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable rizo-api
```

### 7. nginx va HTTPS

```bash
sudo mkdir -p /var/www/rizo && sudo chown ubuntu:ubuntu /var/www/rizo
sed 's/RIZO_DOMAIN/<rizo-domen> www.<rizo-domen>/' ~/rizo/deploy/rizo/nginx-rizo.conf | sudo tee /etc/nginx/sites-available/rizo
sudo ln -s /etc/nginx/sites-available/rizo /etc/nginx/sites-enabled/rizo
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d <rizo-domen> -d www.<rizo-domen>
```

Domen hali tasdiqlanmagan bo'lsa (`.uz` ~1 kun): `server_name` ga vaqtincha
`localhost` qo'shing va kompyuterdan SSH tunnel orqali kiring — trafik
shifrlangan, IP orqali esa sayt ochilmaydi:

```bash
ssh -N -L 8080:localhost:80 ubuntu@<server-ip>
# brauzerda: http://localhost:8080/admin/
```

Domen ulangach `localhost` ni olib tashlab, `certbot` ni ishga tushiring.

### 8. Birinchi reliz (serverda qo'lda)

```bash
cd ~/rizo && bash deploy/rizo/server-deploy.sh
```

Tekshirish: `https://<rizo-domen>/admin/` ochiladi, superadmin bilan kirish ishlaydi.

### 9. GitHub Actions uchun kalit

Kompyuterda deploy uchun **alohida** kalit:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/rizo_deploy -N '' -C rizo-deploy
ssh-copy-id -i ~/.ssh/rizo_deploy.pub ubuntu@<server-ip>
```

GitHub → repo → Settings → Environments → **`Rizo`** environment yarating
va unga secretlar:

| Secret | Qiymat |
|---|---|
| `RIZO_SSH_KEY` | `~/.ssh/rizo_deploy` (yopiq kalit, butun fayl) |
| `RIZO_SSH_KNOWN_HOSTS` | `ssh-keyscan -t ed25519 <server-ip>` chiqishi |
| `RIZO_SSH_HOST` | server IP yoki domen |
| `RIZO_SSH_USER` | `ubuntu` |
| `RIZO_APP_DIR` | `/home/ubuntu/rizo` |

Environment'da «Required reviewers» yoqilsa, har reliz tasdiq so'raydi.

## Reliz

Actions → **Rizo deploy (qo'lda)** → Run workflow → `ref` (sukut `dev`,
barqaror bo'lgach — reliz tegi). Tartib:

1. `verify` — Beepost deploy'idagi AYNI bloklovchi testlar;
2. `deploy` — server testdan o'tgan AYNAN o'sha commit'ni oladi va
   `deploy/rizo/server-deploy.sh` ni ishga tushiradi: build → baza zaxirasi
   → migratsiya → backend restart + health → frontend almashadi.
   Biror qadam yiqilsa ishlab turgan tizim tegilmay qoladi.

## Telegram botlar

⚠️ **Beepost bot tokenlarini Rizo'ga HECH QACHON qo'ymang.** Telegram bitta
tokenning xabarlarini faqat bitta serverga beradi — Rizo ularni o'ziga tortib
oladi va Beepost botlari jim qoladi.

1. @BotFather'da Rizo uchun yangi botlar (bildirishnoma va buyurtma boti).
2. Rizo admin → Sozlamalar → Telegram botlar — tokenlarni kiriting.
3. `.env` dan `BOTS_ENABLED=false` va `BOTS_DISABLED_ACK` satrlarini olib
   tashlang, `sudo systemctl restart rizo-api`.

## Elchi integratsiyasi

1. Rizo admin → Integratsiyalar → Elchi: Elchi bergan hamkor kalitlarini kiriting.
2. Elchi tomoniga Rizo domenini bering (webhook manzili uchun).
3. Shu sahifadagi **SOATO tekshiruvi** kartasida Rizo va Elchi tuman
   kodlari solishtiriladi — farq bo'lsa, posilka jo'natishdan oldin tuzating.
4. Sinov: kichik pochta → qop yorlig'i → Elchi «Kiruvchi posilkalar»da bitta
   skan bilan qabul.

## Muammo bo'lsa

```bash
sudo systemctl status rizo-api --no-pager
sudo journalctl -u rizo-api -n 200 --no-pager
ls -lt ~/rizo/server/backups | head        # oxirgi baza zaxiralari
```
