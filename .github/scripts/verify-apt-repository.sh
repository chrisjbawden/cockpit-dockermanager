#!/usr/bin/env bash
set -euo pipefail

repo_dir="${1:-docs}"
key_dir="$(mktemp -d)"
trap 'rm -rf -- "$key_dir"' EXIT
gpg --batch --dearmor --output "$key_dir/repository.gpg" "$repo_dir/cockpit-dockermanager.asc"
gpgv --keyring "$key_dir/repository.gpg" "$repo_dir/dists/stable/InRelease"
gpgv --keyring "$key_dir/repository.gpg" "$repo_dir/dists/stable/Release.gpg" "$repo_dir/dists/stable/Release"
