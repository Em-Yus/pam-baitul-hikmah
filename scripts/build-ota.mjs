import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import AdmZip from 'adm-zip';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const otaDir = path.join(distDir, 'ota');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('Folder dist/index.html belum ada. Jalankan "npm run build" terlebih dahulu.');
}

const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const appVersion = String(pkg.version || '1.0.0');
const apiBase = (process.env.VITE_API_BASE_URL || 'https://pambahi.netlify.app').replace(/\/+$/, '');

// Baca entry script dari dist/index.html untuk deteksi apakah APK bawaan sudah identik
const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
const scriptMatch = indexHtml.match(/src="(\/assets\/[^"]+\.js)"/);
const entryAsset = scriptMatch ? scriptMatch[1] : '';

// Bersihkan folder dist/ota lama sebelum mengemas zip agar tidak ikut masuk ke bundle.zip
fs.rmSync(otaDir, { recursive: true, force: true });

// Buat bundle.zip dari seluruh isi dist/ (dengan index.html di root zip)
const zip = new AdmZip();
const hash = crypto.createHash('sha256');

function addDirToZip(currentDir, relativePrefix = '') {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  for (const entry of entries) {
    if (relativePrefix === '' && entry.name === 'ota') continue;
    const fullPath = path.join(currentDir, entry.name);
    const relPath = relativePrefix ? `${relativePrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDirToZip(fullPath, relPath);
    } else {
      const content = fs.readFileSync(fullPath);
      zip.addFile(relPath, content);
      hash.update(relPath);
      hash.update(content);
    }
  }
}

addDirToZip(distDir);

const shortHash = hash.digest('hex').slice(0, 8);
const bundleVersion = `${appVersion}-${shortHash}`;

fs.mkdirSync(otaDir, { recursive: true });
const zipPath = path.join(otaDir, 'bundle.zip');
zip.writeZip(zipPath);

const zipBuffer = fs.readFileSync(zipPath);
const zipSha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');

const manifest = {
  version: bundleVersion,
  appVersion,
  entryAsset,
  url: `${apiBase}/ota/bundle.zip`,
  sha256: zipSha256,
  sizeBytes: zipBuffer.length,
  releasedAt: new Date().toISOString(),
  notes: `Pembaruan PAM Air Satelit Musholla Baitul Hikmah v${appVersion}`,
};

fs.writeFileSync(path.join(otaDir, 'version.json'), JSON.stringify(manifest, null, 2), 'utf8');

console.log(`OTA bundle siap: version=${bundleVersion}, size=${Math.round(zipBuffer.length / 1024)} KB`);
