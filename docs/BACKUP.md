# Backup

Every night GitHub Actions ([.github/workflows/backup.yml](../.github/workflows/backup.yml)):

- dumps the production database (PostgreSQL 18 on Railway), encrypts it and stores it in
  Cloudflare R2 (`db/olga-<date>.dump.gpg`, deleted after 90 days by the bucket rule `db-90-days`)
  and as a GitHub artifact (30 days);
- copies production photos that are new since the last run from Cloudinary (folder `olga-shop/`)
  to R2 (`photos/olga-shop/<id>.<ext>`). Photos are never deleted from R2, even when they are
  deleted in Cloudinary.

Both live in the private R2 bucket `mariya-backups` (Cloudflare → Storage & databases →
R2 Object Storage). The API token `github-backup` can only read and write objects in this bucket.

The `pg_dump` client version (image `postgres:18-alpine`) must not be older than the server.
If Railway upgrades Postgres, change the version number in the workflow and here.

## Setup (once)

1. Railway → Postgres service → Variables → copy `DATABASE_PUBLIC_URL`.
   If it is missing: Settings → Networking → TCP Proxy.
2. Pick a long encryption passphrase and store it in a password manager.
   Without it the backup cannot be opened.
3. Cloudflare → R2: bucket `mariya-backups` (private), lifecycle rule `db-90-days` with prefix `db/`
   (delete after 90 days), Account API token with Object Read & Write on this bucket only.
4. GitHub → Settings → Secrets and variables → Actions → New repository secret:
   - `DATABASE_PUBLIC_URL`
   - `BACKUP_PASSPHRASE`
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (same values as on Railway)
5. Run it manually: Actions → Backup → Run workflow. Both jobs (`backup`, `photos`) should be green,
   and the bucket should contain `db/olga-<date>.dump.gpg` and `photos/olga-shop/…`.
   The first photo run copies everything (about 90 MB), later runs only new files.

If the R2 token leaks, roll it (R2 → Manage API Tokens → `github-backup` → Roll) and update
`R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`.

Artifacts are kept for 30 days. GitHub disables scheduled workflows in a repository with
no activity for 60 days, so check from time to time that the daily runs are still happening.

## Restore the database

1. Cloudflare → R2 → `mariya-backups` → Objects → `db/` → download the file for the date you need.
   Copies from the last 30 days are also in Actions → a Backup run → artifact (zip).
2. Decrypt it (you will be asked for the passphrase):

   ```bash
   gpg -o olga.dump -d olga-<date>.dump.gpg
   ```

3. Start an empty database (locally, to verify). Use an image version no lower than
   the one the dump was taken from:

   ```bash
   docker run -d --name restore-test -e POSTGRES_PASSWORD=test -p 5433:5432 postgres:18-alpine
   docker exec restore-test createdb -U postgres olga_restore
   docker exec -i restore-test pg_restore -U postgres --no-owner -d olga_restore < olga.dump
   ```

4. Check that the data is there:

   ```bash
   docker exec restore-test psql -U postgres -d olga_restore -c "select count(*) from products;"
   ```

Restore into the production database only deliberately and with a dump you have already verified:
first make sure the backup opens locally (steps 1-4).

## Restore photos

Needed only if files disappear from Cloudinary: the database keeps their Cloudinary ids, so uploading
them back under the same ids brings the images back without touching the database.

1. Download the copies (AWS CLI v2, keys of a token with access to the bucket):

   ```bash
   export AWS_ACCESS_KEY_ID=… AWS_SECRET_ACCESS_KEY=… AWS_DEFAULT_REGION=auto
   export AWS_ENDPOINT_URL=https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com
   aws s3 sync s3://mariya-backups/photos/ ~/olga-photos/
   ```

2. Upload the missing ones back to Cloudinary with their old ids (from the project folder, with the
   production `CLOUDINARY_*` values in `.env`):

   ```bash
   node --env-file=.env -e '
   const { v2: c } = require("cloudinary"); const fs = require("fs"); const path = require("path");
   c.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY,
     api_secret: process.env.CLOUDINARY_API_SECRET });
   const root = path.join(process.env.HOME, "olga-photos");
   (async () => { for (const f of fs.readdirSync(path.join(root, "olga-shop"))) {
     const id = "olga-shop/" + f.replace(/\.[^.]+$/, "");
     await c.uploader.upload(path.join(root, "olga-shop", f), { public_id: id, overwrite: false });
     console.log(id) } })()'
   ```

   `overwrite: false` keeps the photos that are still in Cloudinary as they are.

## Manual backup

```bash
mkdir -p ~/olga-backups
read -s DBURL        # paste DATABASE_PUBLIC_URL, press Enter once
docker run --rm -e DBURL="$DBURL" -v ~/olga-backups:/backup postgres:18-alpine \
  sh -c 'pg_dump "$DBURL" -Fc --no-owner -f /backup/olga-prod-$(date +%F).dump'
unset DBURL
```

Run each command separately: `read` consumes the next line if you paste them together.
Keep the copy outside the project folder: the dump contains customer data.
