"""Merge the Black Hole report into the existing Wiki catalog in R2."""

import argparse
import getpass
import json
import subprocess
from pathlib import Path

import boto3
from botocore.config import Config


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--endpoint", required=True)
parser.add_argument("--apply", action="store_true")
args = parser.parse_args()
project = Path(__file__).resolve().parent.parent
access_id = getpass.getpass("R2 access key ID: ")
secret = getpass.getpass("R2 secret access key: ")
s3 = boto3.client(
    "s3",
    endpoint_url=args.endpoint,
    region_name="auto",
    aws_access_key_id=access_id,
    aws_secret_access_key=secret,
    config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
)
target = {"Bucket": "trancelabelwiki", "Key": "trance-label-atlas.json"}
original = s3.get_object(**target)
body = original["Body"].read()
backup = project / ".local" / "catalog-r2-before-black-hole.json"
backup.write_bytes(body)
merged = project / ".local" / "catalog-r2-black-hole.json"
subprocess.run(
    ["node", "discovery/black-hole-wiki.mjs", "merge", str(backup), str(merged)],
    cwd=project,
    check=True,
)
result = merged.read_bytes()
before = {row["id"]: row for row in json.loads(body)}
after = {row["id"]: row for row in json.loads(result)}
for key, row in before.items():
    preserved = {k: v for k, v in after[key].items() if k not in {"blackHoleResearch", "researchLogo"}}
    old = {k: v for k, v in row.items() if k not in {"blackHoleResearch", "researchLogo"}}
    if old != preserved:
        raise ValueError(f"Unrelated catalog change: {key}")
if not args.apply:
    print(f"Read-only check complete: {len(before)} existing records; {len(after)} after merge.")
elif json.loads(body) == json.loads(result):
    print(f"R2 already contains the update: {len(after)} records.")
else:
    s3.put_object(**target, Body=result, ContentType="application/json", IfMatch=original["ETag"])
    if s3.get_object(**target)["Body"].read() != result:
        raise RuntimeError("R2 read-back differs from the upload")
    print(f"R2 upload verified: {len(before)} → {len(after)} records.")
