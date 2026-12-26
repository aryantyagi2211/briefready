import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

let passed = 0;

function check(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

interface ManifestShape {
  manifest_version: number;
  name: string;
  version: string;
  permissions: string[];
  host_permissions: string[];
  background: { service_worker: string };
  side_panel: { default_path: string };
  action?: { default_icon?: Record<string, string> };
  icons?: Record<string, string>;
}

function readZipEntryNames(zipBuffer: Buffer): string[] {
  const names: string[] = [];
  let offset = 0;
  // Walk Central Directory File Headers (signature 0x02014b50)
  while (offset + 46 <= zipBuffer.length) {
    if (zipBuffer.readUInt32LE(offset) === 0x02014b50) {
      const nameLen = zipBuffer.readUInt16LE(offset + 28);
      const extraLen = zipBuffer.readUInt16LE(offset + 30);
      const commentLen = zipBuffer.readUInt16LE(offset + 32);
      const nameStart = offset + 46;
      const nameEnd = nameStart + nameLen;
      if (nameEnd <= zipBuffer.length) {
        names.push(zipBuffer.toString('utf8', nameStart, nameEnd));
      }
      offset = nameEnd + extraLen + commentLen;
      continue;
    }
    offset += 1;
  }
  return names;
}

function main(): void {
  const root = process.cwd();
  const extDir = path.join(root, 'extension');
  const manifestPath = path.join(extDir, 'manifest.json');
  const zipPath = path.join(root, 'public', 'briefready-extension.zip');

  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, 'utf8')
  ) as ManifestShape;

  check('manifest.json uses Manifest V3 with strictly scoped permissions', () => {
    assert.equal(manifest.manifest_version, 3);
    assert.deepEqual(
      [...manifest.permissions].sort(),
      ['activeTab', 'scripting', 'sidePanel', 'storage']
    );
    assert.ok(!manifest.host_permissions.includes('<all_urls>'));
    assert.ok(!manifest.host_permissions.includes('*://*/*'));
    assert.ok(manifest.host_permissions.includes('https://web.whatsapp.com/*'));
    assert.ok(manifest.host_permissions.includes('https://mail.google.com/*'));
    assert.ok(manifest.host_permissions.includes('https://www.linkedin.com/*'));
    assert.ok(manifest.host_permissions.includes('https://usebriefready.vercel.app/*'));
    assert.ok(manifest.host_permissions.includes('http://localhost:3000/*'));
  });

  check('all files and icons referenced by manifest.json exist', () => {
    const referencedFiles = new Set<string>([
      manifest.background.service_worker,
      manifest.side_panel.default_path,
      'content-reader.js',
      'sidepanel.css',
      'sidepanel.js',
      'README.md',
      ...Object.values(manifest.icons ?? {}),
      ...Object.values(manifest.action?.default_icon ?? {}),
    ]);
    for (const rel of referencedFiles) {
      const fullPath = path.join(extDir, rel);
      assert.ok(fs.existsSync(fullPath), `Missing extension file: ${rel}`);
      assert.ok(fs.statSync(fullPath).size > 0, `Empty extension file: ${rel}`);
    }
  });

  check('extension JS never stores raw PINs in chrome.storage', () => {
    const js = fs.readFileSync(path.join(extDir, 'sidepanel.js'), 'utf8');
    const storageBlocks = js.match(/chrome\.storage\.local\.set\(\{[\s\S]*?\}\)/g) ?? [];
    assert.ok(storageBlocks.length >= 1);
    for (const block of storageBlocks) {
      assert.ok(!/\bpin\b/i.test(block), 'Raw PIN must never be saved to chrome.storage.local');
    }
  });

  check('downloadable public/briefready-extension.zip exists and uses POSIX forward slashes', () => {
    assert.ok(fs.existsSync(zipPath), 'Missing public/briefready-extension.zip');
    const zipBytes = fs.readFileSync(zipPath);
    assert.ok(zipBytes.length > 1024, 'Extension zip appears unexpectedly small');
    const entryNames = readZipEntryNames(zipBytes);
    assert.ok(entryNames.length >= 10, `Expected at least 10 zip entries, found ${entryNames.length}`);
    for (const name of entryNames) {
      assert.ok(!name.includes('\\'), `Zip entry contains Windows backslash: ${name}`);
    }
    assert.ok(entryNames.includes('icons/icon16.png'), 'Missing POSIX icons/icon16.png entry');
    assert.ok(entryNames.includes('icons/icon48.png'), 'Missing POSIX icons/icon48.png entry');
    assert.ok(entryNames.includes('icons/icon128.png'), 'Missing POSIX icons/icon128.png entry');
  });

  console.log(`\nALL ${passed} EXTENSION MANIFEST CHECKS PASSED!`);
}

main();
