import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile

import yaml


CHECKOUT = Path(__file__).resolve().parents[2]


def run(command, *, env=None, cwd=None, input=None, succeeds=True):
    result = subprocess.run(
        command, env=env, cwd=cwd, input=input, text=True,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
    )
    if (result.returncode == 0) != succeeds:
        # Captured output may contain an exported disposable private key.
        raise AssertionError(f"{command[0]} returned unexpected exit code {result.returncode}")
    return result.stdout


def workflow_step(filename, job, name):
    workflow = yaml.safe_load((CHECKOUT / ".github/workflows" / filename).read_text())
    return next(step["run"] for step in workflow["jobs"][job]["steps"]
                if step.get("name") == name)


def verify(root, env):
    gpg = ["gpg", "--batch", "--pinentry-mode", "loopback", "--passphrase-fd", "0"]
    passphrase = "disposable-test-passphrase\n"
    run(gpg + ["--quick-generate-key", "APT Test <test@example.invalid>",
               "ed25519", "cert", "1d"], env=env, input=passphrase)
    listing = run(["gpg", "--batch", "--with-colons", "--list-secret-keys"], env=env)
    fingerprint = next(line.split(":")[9] for line in listing.splitlines()
                       if line.startswith("fpr:"))
    run(gpg + ["--quick-add-key", fingerprint, "ed25519", "sign", "1d"],
        env=env, input=passphrase)
    private = run(gpg + ["--armor", "--export-secret-keys", fingerprint],
                  env=env, input=passphrase)

    work = root / "work"
    shutil.copytree(CHECKOUT / "docs/dists", work / "docs/dists")
    docs = work / "docs"
    stable = docs / "dists/stable"
    (stable / "InRelease").write_text("stale signature")
    (stable / "Release.gpg").write_text("stale signature")
    generate = workflow_step("gen-repo-distro-meta.yml", "build-repo-metadata",
                             "Generate APT Packages and Release")
    run(["bash", "-c", generate], cwd=work)
    assert not (stable / "InRelease").exists()
    assert not (stable / "Release.gpg").exists()
    release = (stable / "Release").read_text()
    assert "InRelease" not in release and "Release.gpg" not in release

    scratch = root / "signing-temp"
    scratch.mkdir()
    signing_env = dict(
        env, TMPDIR=str(scratch), APT_SIGNING_PRIVATE_KEY=private,
        APT_SIGNING_KEY_FINGERPRINT=fingerprint,
        APT_SIGNING_PASSPHRASE=passphrase.strip(),
    )
    sign = ["bash", str(CHECKOUT / ".github/scripts/sign-apt-repository.sh"), str(docs)]
    pages = workflow_step("pages-build.yml", "build", "Verify APT repository signatures")
    run(sign, env=signing_env)
    assert not list(scratch.iterdir())
    for path in (docs / "cockpit-dockermanager.asc", stable / "InRelease",
                 stable / "Release.gpg"):
        assert path.stat().st_mode & 0o777 == 0o644
    assert "PRIVATE KEY" not in (docs / "cockpit-dockermanager.asc").read_text()
    run(["bash", "-c", pages], cwd=work, env=env)
    print("PASS: regeneration, protected signing subkey, both signatures, public-only export, cleanup")

    for label, changes in [
        ("missing private key", {"APT_SIGNING_PRIVATE_KEY": ""}),
        ("malformed fingerprint", {"APT_SIGNING_KEY_FINGERPRINT": "1234"}),
        ("unknown fingerprint", {"APT_SIGNING_KEY_FINGERPRINT": "A" * 40}),
        ("wrong passphrase", {"APT_SIGNING_PASSPHRASE": "incorrect"}),
    ]:
        run(sign, env=dict(signing_env, **changes), succeeds=False)
        assert not list(scratch.iterdir())
        print(f"PASS: {label} fails closed")

    run(["gpg", "--batch", "--pinentry-mode", "loopback", "--passphrase", "",
         "--quick-generate-key", "Unencrypted APT Test <plain@example.invalid>",
         "ed25519", "sign", "1d"], env=env)
    listing = run(["gpg", "--batch", "--with-colons", "--list-secret-keys",
                   "plain@example.invalid"], env=env)
    plain_fingerprint = next(line.split(":")[9] for line in listing.splitlines()
                             if line.startswith("fpr:"))
    plain_private = run(["gpg", "--batch", "--armor", "--export-secret-keys",
                         plain_fingerprint], env=env)
    plain_env = dict(signing_env, APT_SIGNING_PRIVATE_KEY=plain_private,
                     APT_SIGNING_KEY_FINGERPRINT=plain_fingerprint)
    plain_env.pop("APT_SIGNING_PASSPHRASE")
    run(sign, env=plain_env)
    print("PASS: unencrypted key without a passphrase secret")
    run(sign, env=signing_env)

    keyring = root / "repository.gpg"
    run(["gpg", "--batch", "--dearmor", "--output", str(keyring),
         str(docs / "cockpit-dockermanager.asc")], env=env)
    sources = root / "sources.list"
    sources.write_text(f"deb [arch=all signed-by={keyring}] file:{docs} stable main\n")
    state = root / "apt"
    (state / "lists/partial").mkdir(parents=True)
    (state / "archives/partial").mkdir(parents=True)
    apt = [
        "apt-get", "-o", f"Dir::Etc::sourcelist={sources}",
        "-o", "Dir::Etc::sourceparts=-",
        "-o", f"Dir::State::lists={state / 'lists'}",
        "-o", "Dir::State::status=/dev/null",
        "-o", f"Dir::Cache::archives={state / 'archives'}",
        "-o", "Debug::NoLocking=1",
        "-o", f"APT::Sandbox::User={pwd.getpwuid(os.getuid()).pw_name}",
    ]
    update = apt + ["update", "--error-on=any"]
    run(update)
    downloads = root / "downloads"
    downloads.mkdir()
    run(apt + ["download", "dockermanager"], cwd=downloads)
    assert list(downloads.glob("*.deb"))
    print("PASS: real APT update and package download with signed-by")

    original = (stable / "InRelease").read_text()
    (stable / "InRelease").write_text(original.replace(
        "Origin: cockpit-dockermanager", "Origin: tampered-repository"))
    run(["bash", "-c", pages], cwd=work, env=env, succeeds=False)
    run(update, succeeds=False)
    print("PASS: APT and Pages reject tampered InRelease")
    (stable / "InRelease").write_text(original)
    (stable / "Release").write_text(release + "\nTampered: yes\n")
    run(["bash", "-c", pages], cwd=work, env=env, succeeds=False)
    (stable / "InRelease").unlink()
    run(update, succeeds=False)
    print("PASS: APT and Pages reject tampered detached Release")
    (stable / "Release").write_text(release)
    run(update)
    print("PASS: APT accepts detached-signature fallback")
    (stable / "InRelease").write_text(original)

    unknown = root / "unknown.gpg"
    unknown.write_bytes(b"")
    sources.write_text(f"deb [arch=all signed-by={unknown}] file:{docs} stable main\n")
    run(update, succeeds=False)
    print("PASS: APT rejects an untrusted signing key")
    (stable / "InRelease").unlink()
    run(["bash", "-c", pages], cwd=work, env=env, succeeds=False)
    print("PASS: Pages rejects missing signatures")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="apt-signing-test-") as temporary:
        root = Path(temporary)
        home = root / "keys"
        home.mkdir(mode=0o700)
        env = dict(os.environ, GNUPGHOME=str(home))
        try:
            verify(root, env)
        finally:
            subprocess.run(["gpgconf", "--kill", "gpg-agent"], env=env, check=True)
