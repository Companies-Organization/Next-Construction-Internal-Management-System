# Nginx + Docker Compose: test on the Mac, then deploy to EC2

The production URL is **https://app.nextconstruction.lk**.

```
Browser ──HTTPS──▶ nginx (container, ports 80/443) ──HTTP──▶ app (container, port 3000) ──▶ db (container)
```

Everything runs from `docker-compose.prod.yml`:

| Service   | What it does                                                      | Ports                     |
| --------- | ----------------------------------------------------------------- | ------------------------- |
| `db`      | PostgreSQL 16, data in volume `nextcon_pg_prod`                   | none (internal only)      |
| `migrate` | Runs migrations, then exits (profile `tools`)                     | none                      |
| `seed`    | Creates the first admin, run once (profile `tools`)               | none                      |
| `app`     | The Next.js app, uploads in volume `nextcon_storage`              | `127.0.0.1:3000` (server) |
| `nginx`   | HTTPS, redirect from HTTP, forwards to `app:3000`                 | `80`, `443`               |
| `certbot` | Gets and renews the Let's Encrypt certificate (profile `certbot`) | none                      |

Files:

| File                                           | Use                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------- |
| `deploy/nginx/templates/default.conf.template` | The nginx site. `${SERVER_NAME}` is filled in at start-up.          |
| `docker-compose.prod.yml`                      | Production (EC2).                                                   |
| `docker-compose.nginx-local.yml`               | Override for testing on the Mac (mkcert certificate, no port 3000). |
| `.env.production.example`                      | Template for `.env.production`.                                     |

Never remove the volumes `nextcon_pg_prod`, `nextcon_storage` or `nextcon_letsencrypt`.

---

## Part 1: test on your Mac

This runs the real production build behind nginx with HTTPS, under its own project name
(`nextcon-local`) and its own volumes, so your dev database (port 5433) is not touched.
`npm run dev` can keep running: the local test does not use port 3000. Ports 80 and 443 on the
Mac must be free.

### 1.1 One-time tools

```bash
brew install mkcert
mkcert -install          # trusts a local certificate authority in your browser
```

### 1.2 Point the domain at your Mac (for the test only)

```bash
echo "127.0.0.1 app.nextconstruction.lk" | sudo tee -a /etc/hosts
```

Remove this line after testing (step 1.7), or you will not reach the real server.

### 1.3 Local certificate

Nginx looks for `live/app.nextconstruction.lk/fullchain.pem` and `privkey.pem`, the same layout
as Let's Encrypt:

```bash
mkdir -p deploy/nginx/certs-local/live/app.nextconstruction.lk
mkcert -cert-file deploy/nginx/certs-local/live/app.nextconstruction.lk/fullchain.pem \
       -key-file  deploy/nginx/certs-local/live/app.nextconstruction.lk/privkey.pem \
       app.nextconstruction.lk
```

`deploy/nginx/certs-local` is git-ignored.

### 1.4 A local `.env.production`

```bash
cp .env.production.example .env.production
chmod 600 .env.production
```

Fill in every `CHANGE_ME` with **test values** (not the real production secrets):

- `APP_URL=https://app.nextconstruction.lk` (already set)
- `POSTGRES_PASSWORD` and the same value inside `DATABASE_URL` (host stays `db`)
- `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `JWT_KEY_ID`: `npm run keys:generate -- --print`
- `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`: `openssl rand -base64 32`
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (10+ characters)

### 1.5 Build and start

```bash
export DEPLOYMENT_ID=$(git rev-parse --short HEAD)
LOCAL="docker compose -p nextcon-local -f docker-compose.prod.yml -f docker-compose.nginx-local.yml"

$LOCAL --profile tools build
$LOCAL up -d db
$LOCAL run --rm migrate
$LOCAL run --rm seed          # first time only
$LOCAL up -d app nginx
```

### 1.6 Check

```bash
$LOCAL ps                                              # all "running"/"healthy"
curl -I http://app.nextconstruction.lk                 # 301 to https
curl -fsS https://app.nextconstruction.lk/api/health   # ok
$LOCAL logs -f nginx app                               # Ctrl+C to stop following
```

Then in the browser open https://app.nextconstruction.lk:

- [ ] Padlock shows, no certificate warning
- [ ] Sign in with the seed admin, change the password
- [ ] Save a form (Server Actions work through nginx)
- [ ] Upload a photo (up to 8 MB)
- [ ] Download a PDF document
- [ ] Sign out and sign in again

On Docker Desktop the client IP the app logs is Docker's gateway, not your Mac's. That is
normal; on EC2 it is the real visitor's IP.

### 1.7 Clean up

```bash
$LOCAL down                       # stops; keeps the local test volumes
# $LOCAL down -v                  # also deletes the local test data (local volumes only)
sudo sed -i '' '/app.nextconstruction.lk/d' /etc/hosts
```

---

## Part 2: deploy to EC2

### 2.1 AWS set-up (once)

1. **Instance**: Ubuntu 24.04 LTS, `t3.medium` (building Next.js needs about 2 GB of RAM;
   a `t3.small` works only with swap, see 2.3). Disk: 30 GB gp3.
2. **Elastic IP**: allocate one and attach it to the instance, so the IP never changes.
3. **Security group** (inbound):

   | Port | Source    | Why                     |
   | ---- | --------- | ----------------------- |
   | 22   | Your IP   | SSH                     |
   | 80   | 0.0.0.0/0 | Let's Encrypt, redirect |
   | 443  | 0.0.0.0/0 | The app                 |

   Do not open 3000 or 5432.

4. **DNS** (where nextconstruction.lk is managed): an `A` record
   `app` → the Elastic IP. Check it from the Mac: `dig +short app.nextconstruction.lk`.

### 2.2 Install Docker on the server

```bash
ssh ubuntu@<elastic-ip>
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit                              # log in again so the group applies
ssh ubuntu@<elastic-ip>
docker compose version
```

### 2.3 Swap (only on a 2 GB instance)

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 2.4 Get the code and settings

```bash
git clone <repo-url> ~/nextcon
cd ~/nextcon
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

Fill in every `CHANGE_ME` with **new, real** values (different from the Mac test):
strong `POSTGRES_PASSWORD` (`openssl rand -base64 32 | tr -d '/+='`) also in `DATABASE_URL`,
new JWT keys (`npm run keys:generate -- --print`, run on the Mac and paste),
`NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, the seed admin. Keep `APP_URL=https://app.nextconstruction.lk`.

### 2.5 Build, database, app

```bash
export DEPLOYMENT_ID=$(git rev-parse --short HEAD)
PROD="docker compose -f docker-compose.prod.yml"

$PROD --profile tools build
$PROD up -d db
$PROD run --rm migrate
$PROD run --rm seed               # first time only
$PROD up -d app
curl -fsS http://127.0.0.1:3000/api/health
```

### 2.6 First certificate (once)

Nginx cannot start until the certificate exists, so certbot gets the first one on its own,
using port 80 while nginx is still stopped:

```bash
$PROD run --rm -p 80:80 certbot certonly --standalone \
  -d app.nextconstruction.lk --email <your-email> --agree-tos --no-eff-email
$PROD up -d nginx
```

### 2.7 Check

```bash
curl -I http://app.nextconstruction.lk                 # 301 to https
curl -fsS https://app.nextconstruction.lk/api/health   # ok
$PROD ps
```

Then run the same browser checklist as in 1.6, against the real site.

### 2.8 Certificate renewal (once)

Let's Encrypt certificates last 90 days. Renewal uses the running nginx (webroot), so the
site stays up. Add a cron job:

```bash
crontab -e
```

```cron
30 3 * * 1 cd /home/ubuntu/nextcon && docker compose -f docker-compose.prod.yml run --rm certbot renew --webroot -w /var/www/certbot --quiet && docker compose -f docker-compose.prod.yml exec nginx nginx -s reload
```

Test it once by hand with `--dry-run` in place of `--quiet`.

---

## Part 3: every later release

```bash
cd ~/nextcon
git pull
export DEPLOYMENT_ID=$(git rev-parse --short HEAD)
PROD="docker compose -f docker-compose.prod.yml"

mkdir -p backups
$PROD exec -T db pg_dump -U nextcon -Fc nextcon > backups/prod-$(date +%F-%H%M).dump
$PROD --profile tools build
$PROD run --rm migrate
$PROD up -d app
$PROD up -d nginx                 # add --force-recreate if the nginx template changed
curl -fsS https://app.nextconstruction.lk/api/health
```

Rollback (app only): `DEPLOYMENT_ID=<previous sha> $PROD up -d app`. With a migration,
restore the backup first (see the `release` skill).

Copy `backups/` off the server (S3 or another machine); a backup that only lives on the
same EC2 disk is lost with the instance.

---

## Troubleshooting

| What you see                             | Likely cause and fix                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `nginx` keeps restarting                 | Certificate missing. `$PROD logs nginx`; run step 2.6 (or 1.3 on the Mac).       |
| 502 Bad Gateway                          | App is not up. `$PROD ps`, `$PROD logs app` (often a missing env variable).      |
| 413 Request Entity Too Large             | Upload over 10 MB; raise `client_max_body_size` in the template.                 |
| `origin_not_allowed` / actions fail      | `APP_URL` is not exactly `https://app.nextconstruction.lk`.                      |
| Signed in, then straight back to sign-in | The site was opened over plain HTTP; cookies are `Secure`. Use https.            |
| certbot: "Timeout during connect"        | DNS not pointing at the Elastic IP yet, or port 80 closed in the security group. |
| Port 80/443 "already in use" on Mac      | Something else listens there (another nginx, Apache). Stop it for the test.      |
