#!/usr/bin/env bash
set -euo pipefail

: "${APT_SIGNING_PRIVATE_KEY:?Set APT_SIGNING_PRIVATE_KEY to an ASCII-armored private key}"
: "${APT_SIGNING_KEY_FINGERPRINT:?Set APT_SIGNING_KEY_FINGERPRINT to the full primary key fingerprint}"

if [[ ! "$APT_SIGNING_KEY_FINGERPRINT" =~ ^([A-Fa-f0-9]{40}|[A-Fa-f0-9]{64})$ ]]; then
  echo "APT_SIGNING_KEY_FINGERPRINT must be a full hexadecimal fingerprint." >&2
  exit 1
fi

repo_dir="${1:-docs}"
release="$repo_dir/dists/stable/Release"
test -s "$release"

umask 077
GNUPGHOME="$(mktemp -d)"
export GNUPGHOME
trap 'gpgconf --kill gpg-agent; rm -rf -- "$GNUPGHOME"' EXIT

printf '%s\n' "$APT_SIGNING_PRIVATE_KEY" | gpg --batch --import
unset APT_SIGNING_PRIVATE_KEY

gpg --batch --yes --armor --export "$APT_SIGNING_KEY_FINGERPRINT" \
  > "$repo_dir/cockpit-dockermanager.asc"
test -s "$repo_dir/cockpit-dockermanager.asc"
gpg --batch --yes --export "$APT_SIGNING_KEY_FINGERPRINT" > "$GNUPGHOME/repository.gpg"

gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 \
  --local-user "$APT_SIGNING_KEY_FINGERPRINT" --digest-algo SHA256 \
  --armor --detach-sign --output "$release.gpg" "$release" \
  3<<< "${APT_SIGNING_PASSPHRASE:-}"
gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 \
  --local-user "$APT_SIGNING_KEY_FINGERPRINT" --digest-algo SHA256 \
  --clearsign --output "$repo_dir/dists/stable/InRelease" "$release" \
  3<<< "${APT_SIGNING_PASSPHRASE:-}"
unset APT_SIGNING_PASSPHRASE

gpgv --keyring "$GNUPGHOME/repository.gpg" "$release.gpg" "$release"
gpgv --keyring "$GNUPGHOME/repository.gpg" "$repo_dir/dists/stable/InRelease"
chmod 644 "$repo_dir/cockpit-dockermanager.asc" "$release.gpg" "$repo_dir/dists/stable/InRelease"
