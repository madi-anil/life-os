/**
 * Open Knowledge Format (OKF) v0.3 parser and deterministic bundle search.
 * Zero external dependencies; safe for both Node server and browser bundles.
 */

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SEARCH_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'about',
  'can',
  'do',
  'does',
  'for',
  'from',
  'how',
  'i',
  'in',
  'is',
  'me',
  'my',
  'of',
  'on',
  'or',
  'should',
  'the',
  'this',
  'to',
  'what',
  'where',
  'which',
  'why',
  'with',
]);

function stripInlineComment(raw) {
  let inSingle = false;
  let inDouble = false;
  let escaped = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inDouble) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'") {
        if (raw[i + 1] === "'") {
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }
    if (ch === '"') {
      inDouble = true;
    } else if (ch === "'") {
      inSingle = true;
    } else if (ch === '#' && (i === 0 || /\s/.test(raw[i - 1]))) {
      return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

function unescapeDoubleQuoted(value) {
  return value.replace(/\\(["\\ntr])/g, (_, ch) => {
    if (ch === 'n') return '\n';
    if (ch === 't') return '\t';
    if (ch === 'r') return '\r';
    return ch;
  });
}

function parseFlowList(raw) {
  const inner = raw.slice(1, -1).trim();
  if (!inner) return [];

  const items = [];
  let buf = '';
  let inSingle = false;
  let inDouble = false;
  let escaped = false;

  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (inDouble) {
      buf += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (inSingle) {
      buf += ch;
      if (ch === "'") {
        if (inner[i + 1] === "'") {
          buf += inner[i + 1];
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      buf += ch;
    } else if (ch === "'") {
      inSingle = true;
      buf += ch;
    } else if (ch === ',') {
      const part = buf.trim();
      if (part) items.push(parseScalar(part));
      buf = '';
    } else {
      buf += ch;
    }
  }

  const tail = buf.trim();
  if (tail) items.push(parseScalar(tail));
  return items;
}

function parseScalar(raw) {
  const trimmed = stripInlineComment(raw);
  if (trimmed === '') return '';

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return unescapeDoubleQuoted(trimmed.slice(1, -1));
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return parseFlowList(trimmed);
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null' || trimmed === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function countIndent(line) {
  let n = 0;
  while (n < line.length && line[n] === ' ') n += 1;
  return n;
}

function parseKeyValue(trimmed) {
  const match = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(trimmed);
  if (!match) return null;
  const key = match[1];
  if (FORBIDDEN_KEYS.has(key)) return null;
  return { key, rest: match[2].trim() };
}

function parseFrontmatterYaml(yamlText) {
  const lines = yamlText.split('\n');
  const root = {};
  const stack = [{ indent: -1, container: root, key: null, parent: null }];

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const indent = countIndent(rawLine);

    if (/^-\s*(.*)$/.test(trimmed)) {
      const itemText = trimmed.replace(/^-\s*/, '');
      while (stack.length > 1 && stack[stack.length - 1].indent > indent) {
        stack.pop();
      }
      const top = stack[stack.length - 1];
      if (!Array.isArray(top.container)) {
        if (top.parent && top.key && Object.keys(top.container).length === 0) {
          const list = [];
          top.parent[top.key] = list;
          top.container = list;
        } else {
          continue;
        }
      }
      top.container.push(parseScalar(itemText));
      continue;
    }

    const kv = parseKeyValue(trimmed);
    if (!kv) continue;

    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }

    let current = stack[stack.length - 1];
    if (Array.isArray(current.container)) {
      stack.pop();
      current = stack[stack.length - 1];
    }

    if (kv.rest === '') {
      let nextContainer = {};
      for (let j = i + 1; j < lines.length; j += 1) {
        const nextRaw = lines[j];
        const nextTrim = nextRaw.trim();
        if (!nextTrim || nextTrim.startsWith('#')) continue;
        const nextIndent = countIndent(nextRaw);
        if (nextIndent >= indent && /^-\s*/.test(nextTrim)) {
          nextContainer = [];
        }
        break;
      }
      current.container[kv.key] = nextContainer;
      stack.push({
        indent,
        container: nextContainer,
        key: kv.key,
        parent: current.container,
      });
    } else {
      current.container[kv.key] = parseScalar(kv.rest);
    }
  }

  return root;
}

function normalizeBundlePath(rawPath) {
  if (typeof rawPath !== 'string') return '';
  const cleaned = rawPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (!cleaned) return '';
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

function extractBundleRelativeLinks(body) {
  const withoutFences = body.replace(/```[\s\S]*?```/g, '');
  const withoutInlineCode = withoutFences.replace(/`[^`\n]*`/g, '');
  const linkRe = /(?<!!)\[[^\]]+\]\((\/[^)\s#]+)(?:#[^)\s]*)?\)/g;
  const links = [];
  const seen = new Set();

  let match = linkRe.exec(withoutInlineCode);
  while (match !== null) {
    const target = match[1].trim();
    if (
      target.startsWith('/') &&
      !target.startsWith('//') &&
      !target.includes('..') &&
      !target.includes('\\') &&
      !seen.has(target)
    ) {
      seen.add(target);
      links.push(target);
    }
    match = linkRe.exec(withoutInlineCode);
  }
  return links;
}

function computeFreshness(staleAfter, nowIso) {
  if (typeof staleAfter !== 'string' || !staleAfter.trim()) return 'fresh';
  const staleMs = Date.parse(staleAfter);
  if (!Number.isFinite(staleMs)) return 'fresh';
  const parsedNow = Date.parse(nowIso);
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();
  return staleMs < nowMs ? 'stale' : 'fresh';
}

/**
 * Parses an OKF v0.3 markdown document with YAML frontmatter.
 * Returns null cleanly for non-OKF markdown files (missing okf_version or type).
 */
export function parseOkfDocument(markdown, path = '', nowIso = new Date().toISOString()) {
  if (typeof markdown !== 'string' || !markdown.trim()) return null;

  const normalized = markdown.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) return null;

  const closeMatch = /\n---(?:\n|$)/.exec(normalized.slice(3));
  if (!closeMatch) return null;

  const frontmatterRaw = normalized.slice(4, 3 + closeMatch.index);
  const body = normalized.slice(3 + closeMatch.index + closeMatch[0].length).trim();

  let frontmatter;
  try {
    frontmatter = parseFrontmatterYaml(frontmatterRaw);
  } catch {
    return null;
  }

  const rawVersion = frontmatter.okf_version;
  const rawType = frontmatter.type;
  const okfVersion =
    rawVersion === undefined || rawVersion === null ? '' : String(rawVersion).trim();
  const type = rawType === undefined || rawType === null ? '' : String(rawType).trim();

  if (!okfVersion || !type) return null;

  const resource =
    typeof frontmatter.resource === 'string' && frontmatter.resource.trim()
      ? normalizeBundlePath(frontmatter.resource)
      : '';
  const normalizedPath = normalizeBundlePath(path) || resource;

  const generatedObj =
    frontmatter.generated && typeof frontmatter.generated === 'object' && !Array.isArray(frontmatter.generated)
      ? frontmatter.generated
      : {};

  const tags = Array.isArray(frontmatter.tags)
    ? frontmatter.tags
        .map((tag) => String(tag || '').trim())
        .filter(Boolean)
    : [];

  const staleAfter =
    typeof frontmatter.stale_after === 'string' ? frontmatter.stale_after.trim() : '';

  return {
    okfVersion,
    type,
    title: typeof frontmatter.title === 'string' ? frontmatter.title.trim() : '',
    description:
      typeof frontmatter.description === 'string' ? frontmatter.description.trim() : '',
    status: typeof frontmatter.status === 'string' ? frontmatter.status.trim() : 'active',
    tags,
    resource: resource || normalizedPath,
    generated: {
      at: typeof generatedObj.at === 'string' ? generatedObj.at.trim() : '',
      by: typeof generatedObj.by === 'string' ? generatedObj.by.trim() : '',
    },
    staleAfter,
    freshness: computeFreshness(staleAfter, nowIso),
    path: normalizedPath,
    links: extractBundleRelativeLinks(body),
    body,
    frontmatter,
  };
}

function extractBundleDocs(bundle) {
  if (!bundle) return [];
  let entries;
  if (Array.isArray(bundle)) {
    entries = bundle;
  } else if (bundle instanceof Map) {
    entries = Array.from(bundle.values());
  } else if (Array.isArray(bundle.docs)) {
    entries = bundle.docs;
  } else if (Array.isArray(bundle.documents)) {
    entries = bundle.documents;
  } else if (typeof bundle === 'object') {
    entries = Object.values(bundle);
  } else {
    return [];
  }

  return entries.filter((doc) => doc && typeof doc === 'object' && typeof doc.type === 'string');
}

function tokenizeQuery(query) {
  const cleaned = String(query || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!cleaned) return { phrase: '', tokens: [] };

  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const meaningful = rawTokens.filter((tok) => tok.length >= 2 && !SEARCH_STOP_WORDS.has(tok));
  const unique = [...new Set(meaningful.length > 0 ? meaningful : rawTokens)];
  return { phrase: cleaned, tokens: unique };
}

function stripMarkdownForSnippet(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[#>*\-\s]+/gm, '')
    .replace(/[`*_~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSnippet(doc, tokens) {
  const rawLines = String(doc.body || '')
    .split('\n')
    .map((line) => stripMarkdownForSnippet(line))
    .filter((line) => line.length >= 16);

  if (tokens.length > 0) {
    for (const line of rawLines) {
      const lower = line.toLowerCase();
      if (tokens.some((tok) => lower.includes(tok))) {
        return line.length > 220 ? `${line.slice(0, 217).trimEnd()}…` : line;
      }
    }
  }

  const fallback = doc.description || rawLines[0] || doc.title || '';
  return fallback.length > 220 ? `${fallback.slice(0, 217).trimEnd()}…` : fallback;
}

function countOccurrences(haystack, needle) {
  if (!haystack || !needle) return 0;
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1 && count < 4) {
    count += 1;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}

/**
 * Deterministic traversal and ranking over parsed OKF documents.
 * Prefers index.md linked concepts plus exact title and tag matches.
 */
export function searchOkfBundle(bundle, query, { limit = 4 } = {}) {
  const docs = extractBundleDocs(bundle);
  if (docs.length === 0) return [];

  const parsedLimit = Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 4;
  const maxHits = Math.max(1, Math.min(20, parsedLimit));
  const { phrase, tokens } = tokenizeQuery(query);
  if (!phrase || tokens.length === 0) return [];

  const indexLinks = new Set();
  for (const doc of docs) {
    const isIndex = doc.type === 'index' || doc.path === '/index.md' || doc.path.endsWith('/index.md');
    if (isIndex && Array.isArray(doc.links)) {
      for (const link of doc.links) indexLinks.add(link);
    }
  }

  const ranked = [];
  for (const doc of docs) {
    const titleLower = String(doc.title || '').toLowerCase();
    const descLower = String(doc.description || '').toLowerCase();
    const typeLower = String(doc.type || '').toLowerCase();
    const pathLower = String(doc.path || doc.resource || '').toLowerCase();
    const bodyLower = String(doc.body || '').toLowerCase();
    const tagsLower = Array.isArray(doc.tags)
      ? doc.tags.map((t) => String(t || '').toLowerCase())
      : [];

    let score = 0;

    if (phrase.length >= 3) {
      if (titleLower.includes(phrase)) score += 25;
      if (tagsLower.some((t) => t === phrase || t.replace(/-/g, ' ') === phrase)) score += 22;
      if (descLower.includes(phrase)) score += 12;
      if (bodyLower.includes(phrase)) score += 8;
    }

    for (const tok of tokens) {
      if (tagsLower.some((t) => t === tok)) {
        score += 14;
      } else if (tagsLower.some((t) => t.includes(tok))) {
        score += 7;
      }

      if (titleLower.includes(tok)) score += 10;
      if (typeLower === tok || typeLower.includes(tok)) score += 6;
      if (descLower.includes(tok)) score += 5;
      if (pathLower.includes(tok)) score += 4;

      const bodyCount = countOccurrences(bodyLower, tok);
      if (bodyCount > 0) {
        score += 2 + Math.min(2, bodyCount - 1);
      }
    }

    if (score <= 0) continue;

    if (indexLinks.has(doc.path) || indexLinks.has(doc.resource)) {
      score += 3;
    }
    if (doc.type === 'index') {
      score -= 1.5;
    }
    if (doc.freshness !== 'stale') {
      score += 0.5;
    }

    ranked.push({
      path: doc.path || doc.resource || '',
      title: doc.title || '',
      type: doc.type || '',
      description: doc.description || '',
      snippet: buildSnippet(doc, tokens),
      freshness: doc.freshness === 'stale' ? 'stale' : 'fresh',
      score: Math.round(score * 100) / 100,
    });
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const titleCmp = a.title.localeCompare(b.title);
    if (titleCmp !== 0) return titleCmp;
    return a.path.localeCompare(b.path);
  });

  return ranked.slice(0, maxHits);
}
