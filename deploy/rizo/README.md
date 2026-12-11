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

# Zaxira S3 bucket'i — pastdagi «Baza zaxirasi» bo'limi. AWS kaliti
# sozlanmaguncha BO'SH qoldiring: to'ldirilgan-u S3 ishlamasa reliz to'xtaydi.
S3_BACKUP_BUCKET=
# Bucket Beepost bilan umumiy — Rizo zaxiralari shu papkada (s3://<bucket>/rizo/...).
S3_BACKUP_PREFIX=rizo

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

## Baza zaxirasi

Zaxirani `server/scripts/db-backup.sh` oladi (Beepost bilan bir xil). U
bazani (`pg_dump`) va qo'shimcha xarajat isboti rasmlarini arxivlaydi.
`S3_BACKUP_BUCKET` to'ldirilgan bo'lsa, nusxani S3 ga ham yuklaydi —
Rizo'da Beepost bucket'idagi alohida papkaga (`S3_BACKUP_PREFIX=rizo`):
`s3://<bucket>/rizo/db-backups/` va `s3://<bucket>/rizo/proof-backups/`.
Beepost'da papka bo'sh — uning yo'llari o'zgarmaydi.

| Qachon | Qayerga | Lokal nechta qoladi |
|---|---|---|
| Har relizda, migratsiyadan oldin (`server-deploy.sh`) | `~/rizo/server/backups/` (+ S3) | oxirgi 3 tasi |
| Har kuni 03:00 Toshkent (cron, 22:00 UTC) | `~/rizo-data/backups/` (+ S3) | oxirgi 7 tasi |

⚠️ S3 sozlanmaguncha baza ham, zaxiralar ham BITTA serverda turadi. Server
yoki disk yo'qolsa, zaxiralar ham yo'qoladi. Shuning uchun Lightsail'da
avtomatik kunlik snapshot'ni ham yoqing (Lightsail → instance →
Snapshots → Automatic snapshots).

### Kunlik cron (server, `ubuntu` foydalanuvchisi)

```bash
sudo snap install aws-cli --classic        # S3 uchun; cron PATH'iga /snap/bin kiradi
mkdir -p ~/rizo-data/backups && chmod 700 ~/rizo-data/backups
crontab -e
```

```cron
# Rizo: har kungi baza zaxirasi - 03:00 Toshkent (22:00 UTC).
PATH=/snap/bin:/usr/local/bin:/usr/bin:/bin
0 22 * * * cd /home/ubuntu/rizo/server && BACKUP_DIR=/home/ubuntu/rizo-data/backups KEEP_LOCAL_BACKUPS=7 flock -n /tmp/rizo-db-backup.lock bash scripts/db-backup.sh >> /home/ubuntu/rizo-data/backup.log 2>&1
```

Natija: `tail ~/rizo-data/backup.log`. Xabarnoma yo'q, shuning uchun log'ni
vaqti-vaqti bilan ko'rib turing.

⚠️ Isbot arxivi har safar TO'LIQ olinadi. Rasmlar ko'paygach lokal 7 + 3
arxiv diskni to'ldirishi mumkin: `df -h` ni kuzating, kerak bo'lsa
`KEEP_LOCAL_BACKUPS` ni kamaytiring.

### S3 ga ulash (egasi qiladi — kalit faqat egada)

Yangi bucket kerak emas: Rizo zaxiralari Beepost bucket'idagi `rizo/`
papkasiga tushadi. Lekin kalit **alohida** — Beepost kalitini Rizo
serveriga KO'CHIRMANG: Rizo serveri buzilsa, Beepost zaxiralari
(Beepost mijozlari ma'lumoti) ham qo'lga tushardi. Rizo kaliti faqat
`rizo/` ga YOZA oladi — o'qiy ham, o'chira ham olmaydi.

1. **IAM → Users → Create user** `rizo-backup` (konsolga kirishsiz). Unga
   inline policy (`<bucket>` o'rniga Beepost bucket nomi):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Action": ["s3:PutObject", "s3:AbortMultipartUpload"],
       "Resource": "arn:aws:s3:::<bucket>/rizo/*"
     }]
   }
   ```

   Keyin Security credentials → Create access key → «CLI».
2. Bucket → **Management → Lifecycle rules**: 60 kunlik o'chirish qoidasi
   BUTUN bucket'ga qo'yilganini tekshiring. Faqat `db-backups/` ga qo'yilgan
   bo'lsa, `rizo/` uchun ham xuddi shunday qoida qo'shing — aks holda Rizo
   zaxiralari o'chmay to'planaveradi.
3. Kalitni serverga **o'z kompyuteringizdan** kiriting (`sudo`siz —
   cron va reliz `ubuntu` ostida ishlaydi):

   ```bash
   ssh -t ubuntu@<server-ip> 'aws configure'
   ```

   Region: bucket turgan region, output: `json`. Tekshirish:
   `ssh ubuntu@<server-ip> 'aws sts get-caller-identity'`.
4. `server/.env` da `S3_BACKUP_BUCKET=<bucket>` va `S3_BACKUP_PREFIX=rizo`
   qiling va sinang:

   ```bash
   cd ~/rizo/server && bash scripts/db-backup.sh
   # «✅ S3 ga yuklandi: s3://<bucket>/rizo/db-backups/...» chiqishi kerak
   ```

> Beepost bucket'i AWS S3 emas, **Lightsail Object Storage** bo'lsa: u yerda
> kalitni papka bilan cheklab bo'lmaydi (Lightsail kaliti butun bucket'ni
> o'qiydi va o'chiradi). Unda Rizo uchun ALOHIDA Lightsail bucket oching va
> `S3_BACKUP_PREFIX` ni bo'sh qoldiring.

S3 yoqilgach yuklash yiqilsa, reliz migratsiyadan OLDIN to'xtaydi (ataylab:
zaxirasiz migratsiya yo'q). Shoshilinch holatda `S3_BACKUP_BUCKET` ni
bo'shating: lokal zaxira baribir olinadi.

### Zaxirani tiklab tekshirish

Asosiy bazaga tegmaydi — vaqtinchalik bo'sh bazaga tiklaydi:

```bash
cd ~/rizo/server
sudo -u postgres createdb -O <db-user> rizo_restore_check
VERIFY_DB_URL=postgres://<db-user>:<parol>@localhost:5432/rizo_restore_check \
  bash scripts/verify-backup.sh ~/rizo-data/backups/db-backup-<sana>.sql.gz
sudo -u postgres dropdb rizo_restore_check
```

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
