
<h1 align="center">🐳 Cockpit Docker Manager</h1>
  
**Docker Manager** is a lightweight and intuitive utility designed to help you manage your Docker containers via a simplified interface. Whether you're a system administrator, developer, or DevOps engineer, DockerManager makes container visibility and management easier and more accessible.

---

<div align="center">
  <img src="misc/interface.png" alt="DockerManager Interface" style="width:70%; margin:auto;"/>
</div>

---

## 🚀 Features

- ✅ List, start, stop, search and restart containers
- 🔍 View container status, uptime, details and exposed ports
- 💻 In window terminal (now with individual container terminal functionality)
- 💾 Image management

## 🛠️ Installation

### Ubuntu/DEB:

<dl>
  <dd>
   <dd>
    <dd>
       <dd>
    <dd>
  
**Automatic (recommended)**
```shell
sudo apt install -y ca-certificates curl gnupg
sudo install -d -m 0755 /etc/apt/keyrings
key_file="$(mktemp)"
curl -fsSL https://chrisjbawden.github.io/cockpit-dockermanager/cockpit-dockermanager.asc \
  -o "$key_file"
gpg --show-keys --with-fingerprint "$key_file"
# Check the fingerprint against the repository maintainer's published fingerprint.
sudo gpg --batch --yes --dearmor -o /etc/apt/keyrings/cockpit-dockermanager.gpg \
  "$key_file"
sudo chmod 0644 /etc/apt/keyrings/cockpit-dockermanager.gpg
rm "$key_file"

echo "deb [signed-by=/etc/apt/keyrings/cockpit-dockermanager.gpg arch=all] https://chrisjbawden.github.io/cockpit-dockermanager stable main" \
  | sudo tee /etc/apt/sources.list.d/cockpit-dockermanager.list

sudo apt update
sudo apt install dockermanager
```

For existing installations, replace the old source entry with the command above;
do not keep a second entry using `trusted=yes`. The signing key is trusted only
for this repository, not globally.
<details>
  <summary><strong>Manual</strong></summary>

```shell
curl -L -o dockermanager.deb https://github.com/chrisjbawden/cockpit-dockermanager/releases/download/latest/dockermanager.deb && sudo dpkg -i dockermanager.deb
```
</details>
  
  </dd>
    </dd>
      </dd>
  </dd>
  </dd>
<dl>
  
### Fedora/RHEL:

<dl>
  <dd>
   <dd>
    <dd>
       <dd>
    <dd>

**Automatic (recommended)**

```shell
sudo tee /etc/yum.repos.d/cockpit-dockermanager.repo <<'EOF'
[cockpit-dockermanager]
name=Cockpit Docker Manager
baseurl=https://chrisjbawden.github.io/cockpit-dockermanager/yum/stable/
enabled=1
gpgcheck=0
metadata_expire=0
EOF

sudo yum install -y dockermanager
```

<details>
  <summary><strong>Manual</strong></summary>


```shell
curl -sSL https://raw.githubusercontent.com/chrisjbawden/cockpit-dockermanager/main/install-fedora.sh | bash
```
</details>

  </dd>
    </dd>
      </dd>
  </dd>
  </dd>
<dl>

### SUSE (openSUSE / SLES):

<dl>
  <dd>
   <dd>
    <dd>
       <dd>
    <dd>

**Manual**

```shell
curl -sSL https://raw.githubusercontent.com/chrisjbawden/cockpit-dockermanager/main/install-suse.sh | bash
```

  </dd>
    </dd>
      </dd>
  </dd>
  </dd>
</dl>

### Arch Linux (AUR):

<dl>
  <dd>
   <dd>
    <dd>
       <dd>
    <dd>

**Automatic (Paru or Yay)**

```shell
paru cockpit-dockermanager
```

<details>
  <summary><strong>Manual</strong></summary>


```shell
git clone https://aur.archlinux.org/cockpit-dockermanager.git
cd cockpit-dockermanager
makepkg -si
```
</details>

  </dd>
    </dd>
      </dd>
  </dd>
  </dd>
<dl>


---

### APT repository signing (maintainers)

APT verifies `InRelease` (or `Release.gpg`) and then the package hashes recorded
in the signed metadata. Individual `.deb` signatures are not required.

Before running **Generate APT + RPM Repo Metadata**, configure:

- Repository secret `APT_SIGNING_PRIVATE_KEY`: the ASCII-armored private signing
  key, exported securely with `gpg --armor --export-secret-keys FULL_FINGERPRINT`.
- Repository secret `APT_SIGNING_PASSPHRASE`: its passphrase (omit for an
  unencrypted key).
- Repository variable `APT_SIGNING_KEY_FINGERPRINT`: the full primary key
  fingerprint, without spaces, from `gpg --list-secret-keys --with-fingerprint`.

Use a dedicated signing key with a signing-capable key or subkey. Keep the
private key out of the repository and logs, limit access to these secrets, and
retain a secure backup. Publish the public fingerprint through a trusted channel
so users can verify the downloaded key before importing it.

The workflow exports only the selected public key to
`docs/cockpit-dockermanager.asc`, signs both metadata formats, and verifies both
signatures before committing or deploying. Missing secrets, an unavailable key,
or a signing failure stop publication. The temporary GPG home is removed on exit.
The Pages workflow also verifies the signatures before publishing, including
when it is triggered by documentation changes.

Run the metadata workflow manually for the first signed publication, then check
that the Pages site serves `cockpit-dockermanager.asc`,
`dists/stable/InRelease`, and `dists/stable/Release.gpg` before advertising the
new installation instructions. For a fork, enable GitHub Pages using GitHub
Actions and replace the upstream base URL in the installation instructions with
your fork's Pages URL. When rotating keys, distribute the new public key to
clients before switching the signing fingerprint.

### Changelog

#### v1.0.9.1
- Container health
- Bugfix - typo

#### v1.0.8.2
- Network and disk stats added
- Mobile view styling added

#### v1.0.8
- Toast notification modified
- Integrated cockpit superuser mechanism for permission management
- Theme support added

#### v1.0.7.3
- Bugfix - start/stop buttons in container dialog/pane
- Bugfix - toast notification styling
- Change to error handling - includes cli std output for torubleshooting
- 'Auto Prune' adjusted to remove all unused images (instead of only dangling)

#### v1.0.7.2
- Bugfix - stats
- Banner converted to toast notifications
- Bugfix - prunning button

#### v1.0.7

- Added modal to wrap logs, details and individual container terminal functionality
- Minor UI changes
- Added ability to delete containers


<div align="center">
  <a href="https://chrisjbawden.github.io/cockpit-dockermanager/index.html" target="_blank" rel="noopener noreferrer">...</a>
</div>
