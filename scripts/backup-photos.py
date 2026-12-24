#!/usr/bin/env python3
"""Downloads the production photos from Cloudinary that the backup does not have yet.

Used by .github/workflows/backup.yml. Standard library only, so the workflow needs no installs.

  python3 scripts/backup-photos.py --existing keys.txt --out photos/

--existing: a file with the object keys already in R2 (one per line or tab-separated, as
`aws s3api list-objects-v2 --output text` prints them). Keys look like
`photos/olga-shop/abc123.webp`.
--out: directory to download into; files land at <out>/<public_id>.<format>, so syncing it to
`s3://bucket/photos/` gives exactly those keys.

Only the production folder `olga-shop/` is copied: `olga-shop-dev/` holds staging and local uploads.
Photos deleted in Cloudinary stay in the backup: protecting against deletion is the point.
Requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.
"""

import argparse
import base64
import json
import os
import sys
import urllib.parse
import urllib.request

PREFIX = 'olga-shop/'
KEY_PREFIX = 'photos/'


def list_resources(cloud: str, auth: str):
    """Yields every uploaded image under PREFIX via the Admin API (500 per page)."""
    cursor = None
    while True:
        params = {'prefix': PREFIX, 'max_results': '500'}
        if cursor:
            params['next_cursor'] = cursor
        url = (
            f'https://api.cloudinary.com/v1_1/{cloud}/resources/image/upload?'
            + urllib.parse.urlencode(params)
        )
        req = urllib.request.Request(url, headers={'Authorization': f'Basic {auth}'})
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.load(resp)
        yield from data.get('resources', [])
        cursor = data.get('next_cursor')
        if not cursor:
            return


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--existing', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--limit', type=int, default=0, help='download at most N files (testing)')
    args = parser.parse_args()

    cloud = os.environ['CLOUDINARY_CLOUD_NAME']
    auth = base64.b64encode(
        f"{os.environ['CLOUDINARY_API_KEY']}:{os.environ['CLOUDINARY_API_SECRET']}".encode()
    ).decode()

    with open(args.existing, encoding='utf-8') as f:
        existing = {k for k in f.read().split() if k and k != 'None'}

    total = 0
    missing = []
    for res in list_resources(cloud, auth):
        total += 1
        rel = f"{res['public_id']}.{res['format']}"
        if KEY_PREFIX + rel not in existing:
            missing.append((rel, res['secure_url'], res.get('bytes')))

    # An empty listing means wrong credentials or folder, not "no photos": fail loudly.
    if total == 0:
        print(f'No images found under {PREFIX} in Cloudinary', file=sys.stderr)
        return 1

    already = total - len(missing)
    if args.limit:
        missing = missing[: args.limit]

    downloaded = 0
    for rel, url, size in missing:
        path = os.path.join(args.out, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with urllib.request.urlopen(url, timeout=120) as resp, open(path, 'wb') as out:
            body = resp.read()
            out.write(body)
        if size is not None and len(body) != size:
            print(f'{rel}: got {len(body)} bytes, Cloudinary says {size}', file=sys.stderr)
            return 1
        downloaded += 1

    print(f'Cloudinary: {total} photos, already backed up: {already}, downloaded now: {downloaded}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
