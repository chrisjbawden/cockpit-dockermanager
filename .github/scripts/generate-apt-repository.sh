#!/usr/bin/env bash
set -euo pipefail
cd "${1:-docs}"

cat > apt-ftparchive.conf <<'EOF'
Dir {
  ArchiveDir ".";
};
Default {
  Packages::Compress ". gzip";
};
Tree "dists/stable" {
  Sections "main";
  Architectures "amd64 all";
};
APT::FTPArchive::Release {
  Origin "cockpit-dockermanager";
  Label "cockpit-dockermanager";
  Suite "stable";
  Codename "stable";
  Architectures "amd64 all";
  Components "main";
  Description "Minimal repo (binary-all hosted packages)";
};
EOF

apt-ftparchive -c apt-ftparchive.conf packages dists/stable/main/binary-all > dists/stable/main/binary-all/Packages
gzip -9c dists/stable/main/binary-all/Packages > dists/stable/main/binary-all/Packages.gz

apt-ftparchive -c apt-ftparchive.conf packages dists/stable/main/binary-amd64 > dists/stable/main/binary-amd64/Packages
gzip -9c dists/stable/main/binary-amd64/Packages > dists/stable/main/binary-amd64/Packages.gz

rm -f dists/stable/InRelease dists/stable/Release.gpg
apt-ftparchive -c apt-ftparchive.conf release dists/stable > dists/stable/Release

rm -f apt-ftparchive.conf
