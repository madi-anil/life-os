import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseOkfDocument } from '../shared/okf.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OKF_DIR = path.join(REPO_ROOT, '.okf');
const OUT_FILE = path.join(REPO_ROOT, 'client', 'src', 'data', 'okfBundle.json');

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z_-]{20,}/,
  /postgres(?:ql)?:\/\/[^\s"'`]+/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bsk-[A-Za-z0-9]{20,}\b/,
];

function collectMarkdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectMarkdownFiles(fullPath));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      files.push(fullPath);
    }
  }

  return files.sort((a, b) => a.localeCompare(b));
}

function buildOkfBundle() {
  if (!fs.existsSync(OKF_DIR)) {
    throw new Error(`Knowledge directory not found: ${OKF_DIR}`);
  }

  const mdFiles = collectMarkdownFiles(OKF_DIR);
  const parsedDocs = [];
  const knownTargets = new Set();

  for (const filePath of mdFiles) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const relPath = `/${path.relative(OKF_DIR, filePath).split(path.sep).join('/')}`;
    const doc = parseOkfDocument(raw, relPath);
    if (!doc) continue;

    for (const pattern of SECRET_PATTERNS) {
      if (pattern.test(doc.body) || pattern.test(doc.title) || pattern.test(doc.description)) {
        throw new Error(`Potential secret detected in ${relPath}`);
      }
    }

    parsedDocs.push(doc);
    if (doc.path) knownTargets.add(doc.path);
    if (doc.resource) knownTargets.add(doc.resource);
  }

  const brokenLinks = [];
  let totalLinks = 0;

  for (const doc of parsedDocs) {
    const links = Array.isArray(doc.links) ? doc.links : [];
    for (const link of links) {
      totalLinks += 1;
      if (!knownTargets.has(link)) {
        brokenLinks.push(`${doc.path} -> ${link}`);
      }
    }
  }

  if (brokenLinks.length > 0) {
    throw new Error(`Broken bundle-relative links found:\n- ${brokenLinks.join('\n- ')}`);
  }

  const bundle = parsedDocs
    .filter((doc) => !doc.path.startsWith('/runbooks/'))
    .map((doc) => ({
      path: doc.path,
      type: doc.type,
      title: doc.title,
      description: doc.description,
      tags: Array.isArray(doc.tags) ? doc.tags : [],
      freshness: doc.freshness === 'stale' ? 'stale' : 'fresh',
      body: doc.body,
      links: Array.isArray(doc.links) ? doc.links : [],
    }))
    .sort((a, b) => a.path.localeCompare(b.path));

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(bundle), 'utf8');

  console.log(
    `Built client/src/data/okfBundle.json (${bundle.length} documents, ${totalLinks} links verified).`,
  );
}

try {
  buildOkfBundle();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
