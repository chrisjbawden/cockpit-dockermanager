#!/usr/bin/env bash
set -euo pipefail

artifact_dir="${1:?Pass the downloaded APT package artifact directory}"
shopt -s nullglob
packages=("$artifact_dir"/*.deb)
if [[ "${#packages[@]}" -ne 1 ]]; then
  echo "Expected exactly one .deb in the APT package artifact." >&2
  exit 1
fi

package="${packages[0]}"
package_name="$(dpkg-deb --field "$package" Package)"
version="$(dpkg-deb --field "$package" Version)"
architecture="$(dpkg-deb --field "$package" Architecture)"
if [[ "$architecture" != all || ! "$package_name" =~ ^dockermanager(-canary)?$ ]]; then
  echo "Expected an architecture-all Docker Manager package." >&2
  exit 1
fi

destination="docs/dists/stable/main/binary-all/${package##*/}"
mkdir -p docs/dists/stable/main/binary-all
cp -- "$package" "$destination"
git add -f -- "$destination"
if git diff --cached --quiet; then
  echo "APT package is already published."
  exit 0
fi

git config user.name "github-actions[bot]"
git config user.email "github-actions[bot]@users.noreply.github.com"
git commit -m "Publish $package_name $version to APT"
git fetch origin main
git pull --rebase origin main
git push origin HEAD:main
