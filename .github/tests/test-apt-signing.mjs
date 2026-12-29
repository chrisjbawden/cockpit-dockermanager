import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, statSync, unlinkSync, writeFileSync
} from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checkout = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function run(command, args, { succeeds = true, ...options } = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  // Captured output may contain an exported disposable private key.
  assert.equal(result.status === 0, succeeds, `${command} returned unexpected exit code ${result.status}`);
  return result.stdout;
}

test('APT repository signing with disposable keys and isolated APT state', () => {
  const root = mkdtempSync(join(tmpdir(), 'apt-signing-test-'));
  const home = join(root, 'keys');
  mkdirSync(home, { mode: 0o700 });
  const env = { ...process.env, GNUPGHOME: home };
  const gpg = ['--batch', '--pinentry-mode', 'loopback', '--passphrase-fd', '0'];
  const passphrase = 'disposable-test-passphrase\n';
  const fingerprintFor = (identity) => run('gpg', [
    '--batch', '--with-colons', '--list-secret-keys', identity
  ], { env }).split('\n').find((line) => line.startsWith('fpr:')).split(':')[9];
  const script = (name, docs, options = {}) => run('bash', [
    join(checkout, `.github/scripts/${name}-apt-repository.sh`), docs
  ], options);

  try {
    run('gpg', [...gpg, '--quick-generate-key', 'APT Test <test@example.invalid>',
      'ed25519', 'cert', '1d'], { env, input: passphrase });
    const fingerprint = fingerprintFor('test@example.invalid');
    run('gpg', [...gpg, '--quick-add-key', fingerprint, 'ed25519', 'sign', '1d'],
      { env, input: passphrase });
    const privateKey = run('gpg', [...gpg, '--armor', '--export-secret-keys', fingerprint],
      { env, input: passphrase });

    const docs = join(root, 'work/docs');
    cpSync(join(checkout, 'docs/dists'), join(docs, 'dists'), { recursive: true });
    const stable = join(docs, 'dists/stable');
    const releasePath = join(stable, 'Release');
    const inlinePath = join(stable, 'InRelease');
    const detachedPath = join(stable, 'Release.gpg');
    writeFileSync(inlinePath, 'stale signature');
    writeFileSync(detachedPath, 'stale signature');
    const workflow = readFileSync(join(checkout,
      '.github/workflows/gen-repo-distro-meta.yml'), 'utf8');
    const generation = workflow.match(
      /      - name: Generate APT Packages and Release\n        shell: bash\n        run: \|\n([\s\S]*?)(?=\n      - name:)/
    );
    assert.ok(generation, 'Exercise the existing inline metadata-generation step');
    run('bash', ['-c', generation[1].replace(/^          /gm, '')],
      { cwd: join(root, 'work') });
    assert.equal(existsSync(inlinePath), false);
    assert.equal(existsSync(detachedPath), false);
    const release = readFileSync(releasePath, 'utf8');
    assert.doesNotMatch(release, /InRelease|Release\.gpg/);

    const scratch = join(root, 'signing-temp');
    mkdirSync(scratch);
    const signingEnv = {
      ...env, TMPDIR: scratch, APT_SIGNING_PRIVATE_KEY: privateKey,
      APT_SIGNING_KEY_FINGERPRINT: fingerprint,
      APT_SIGNING_PASSPHRASE: passphrase.trim()
    };
    const sign = (changes = {}, succeeds = true) =>
      script('sign', docs, { env: { ...signingEnv, ...changes }, succeeds });
    const verify = (succeeds = true) => script('verify', docs, { env, succeeds });
    sign();
    assert.deepEqual(readdirSync(scratch), []);
    assert.equal(existsSync(home), true);
    const publicPath = join(docs, 'cockpit-dockermanager.asc');
    for (const path of [publicPath, inlinePath, detachedPath]) {
      assert.equal(statSync(path).mode & 0o777, 0o644);
    }
    assert.equal(readFileSync(publicPath, 'utf8').includes('PRIVATE KEY'), false,
      'Only public key material may be exported');
    verify();
    console.log('PASS: regeneration, protected signing subkey, both signatures, public-only export, cleanup');

    for (const [label, changes] of [
      ['missing private key', { APT_SIGNING_PRIVATE_KEY: '' }],
      ['malformed fingerprint', { APT_SIGNING_KEY_FINGERPRINT: '1234' }],
      ['unknown fingerprint', { APT_SIGNING_KEY_FINGERPRINT: 'A'.repeat(40) }],
      ['wrong passphrase', { APT_SIGNING_PASSPHRASE: 'incorrect' }]
    ]) {
      sign(changes, false);
      assert.deepEqual(readdirSync(scratch), []);
      console.log(`PASS: ${label} fails closed`);
    }

    run('gpg', ['--batch', '--pinentry-mode', 'loopback', '--passphrase', '',
      '--quick-generate-key', 'Unencrypted APT Test <plain@example.invalid>',
      'ed25519', 'sign', '1d'], { env });
    const plainFingerprint = fingerprintFor('plain@example.invalid');
    const plainPrivate = run('gpg', ['--batch', '--armor', '--export-secret-keys',
      plainFingerprint], { env });
    const plainEnv = {
      ...signingEnv, APT_SIGNING_PRIVATE_KEY: plainPrivate,
      APT_SIGNING_KEY_FINGERPRINT: plainFingerprint
    };
    delete plainEnv.APT_SIGNING_PASSPHRASE;
    script('sign', docs, { env: plainEnv });
    console.log('PASS: unencrypted key without a passphrase secret');
    sign();

    const keyring = join(root, 'repository.gpg');
    run('gpg', ['--batch', '--dearmor', '--output', keyring, publicPath], { env });
    const sources = join(root, 'sources.list');
    writeFileSync(sources, `deb [arch=all signed-by=${keyring}] file:${docs} stable main\n`);
    const state = join(root, 'apt');
    mkdirSync(join(state, 'lists/partial'), { recursive: true });
    mkdirSync(join(state, 'archives/partial'), { recursive: true });
    const apt = [
      '-o', `Dir::Etc::sourcelist=${sources}`,
      '-o', 'Dir::Etc::sourceparts=-',
      '-o', `Dir::State::lists=${join(state, 'lists')}`,
      '-o', 'Dir::State::status=/dev/null',
      '-o', `Dir::Cache::archives=${join(state, 'archives')}`,
      '-o', 'Debug::NoLocking=1',
      '-o', `APT::Sandbox::User=${userInfo().username}`
    ];
    const update = (succeeds = true) =>
      run('apt-get', [...apt, 'update', '--error-on=any'], { succeeds });
    update();
    const downloads = join(root, 'downloads');
    mkdirSync(downloads);
    run('apt-get', [...apt, 'download', 'dockermanager'], { cwd: downloads });
    assert.ok(readdirSync(downloads).some((file) => file.endsWith('.deb')));
    console.log('PASS: real APT update and package download with signed-by');

    const original = readFileSync(inlinePath, 'utf8');
    writeFileSync(inlinePath, original.replace(
      'Origin: cockpit-dockermanager', 'Origin: tampered-repository'));
    verify(false);
    update(false);
    console.log('PASS: APT and Pages reject tampered InRelease');
    writeFileSync(inlinePath, original);
    writeFileSync(releasePath, `${release}\nTampered: yes\n`);
    verify(false);
    unlinkSync(inlinePath);
    update(false);
    console.log('PASS: APT and Pages reject tampered detached Release');
    writeFileSync(releasePath, release);
    update();
    console.log('PASS: APT accepts detached-signature fallback');
    writeFileSync(inlinePath, original);

    const unknown = join(root, 'unknown.gpg');
    writeFileSync(unknown, '');
    writeFileSync(sources, `deb [arch=all signed-by=${unknown}] file:${docs} stable main\n`);
    update(false);
    console.log('PASS: APT rejects an untrusted signing key');
    unlinkSync(inlinePath);
    verify(false);
    console.log('PASS: Pages rejects missing signatures');
  } finally {
    try {
      run('gpgconf', ['--kill', 'gpg-agent'], { env });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});
