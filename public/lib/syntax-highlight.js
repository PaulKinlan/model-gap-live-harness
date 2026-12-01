const JS_KEYWORDS = new Set([
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'else',
  'export',
  'extends',
  'false',
  'for',
  'from',
  'function',
  'if',
  'import',
  'in',
  'let',
  'new',
  'null',
  'of',
  'return',
  'switch',
  'throw',
  'true',
  'try',
  'typeof',
  'undefined',
  'var',
  'while'
]);

function pushToken(tokens, type, value) {
  if (!value) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === type) {
    last.value += value;
  } else {
    tokens.push({ type, value });
  }
}

function readQuoted(src, start, quoteChar) {
  let i = start + 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      i += Math.min(2, src.length - i);
      continue;
    }
    if (ch === quoteChar) {
      return i + 1;
    }
    if (quoteChar !== '`' && ch === '\n') {
      return i;
    }
    i += 1;
  }
  return src.length;
}

function tryTokenizeHtmlTag(src, start) {
  if (src[start] !== '<') return null;
  let i = start + 1;
  const isClosing = src[i] === '/';
  if (isClosing) i += 1;

  if (i >= src.length || !/[A-Za-z]/.test(src[i])) return null;
  while (i < src.length && /[A-Za-z0-9-]/.test(src[i])) i += 1;

  // Avoid misreading JS comparisons like `a<b` as HTML tags.
  if (start > 0 && /[A-Za-z0-9_$]/.test(src[start - 1])) return null;

  const out = [{ type: 'tag', value: src.slice(start, i) }];

  while (i < src.length) {
    const ch = src[i];
    if (ch === '\n' || ch === '\r') {
      return null;
    }
    if (ch === ' ' || ch === '\t') {
      const wsStart = i;
      while (i < src.length && (src[i] === ' ' || src[i] === '\t')) i += 1;
      out.push({ type: 'plain', value: src.slice(wsStart, i) });
      continue;
    }
    if (ch === '>') {
      out.push({ type: 'tag', value: '>' });
      return { end: i + 1, tokens: out };
    }
    if (ch === '/' && src[i + 1] === '>') {
      out.push({ type: 'tag', value: '/>' });
      return { end: i + 2, tokens: out };
    }
    if (!isClosing && /[A-Za-z_:]/.test(ch)) {
      const attrStart = i;
      while (i < src.length && /[A-Za-z0-9_.:-]/.test(src[i])) i += 1;
      out.push({ type: 'attr', value: src.slice(attrStart, i) });
      while (i < src.length && (src[i] === ' ' || src[i] === '\t')) {
        out.push({ type: 'plain', value: src[i] });
        i += 1;
      }
      if (src[i] === '=') {
        out.push({ type: 'plain', value: '=' });
        i += 1;
        while (i < src.length && (src[i] === ' ' || src[i] === '\t')) {
          out.push({ type: 'plain', value: src[i] });
          i += 1;
        }
        const valCh = src[i];
        if (valCh === '"' || valCh === "'") {
          const endStr = readQuoted(src, i, valCh);
          out.push({ type: 'str', value: src.slice(i, endStr) });
          i = endStr;
        } else {
          const valStart = i;
          while (i < src.length && /[A-Za-z0-9_.:/-]/.test(src[i])) i += 1;
          if (i === valStart) return null;
          out.push({ type: 'str', value: src.slice(valStart, i) });
        }
      }
      continue;
    }
    return null;
  }
  return null;
}

function tokenizeJsAndMarkup(src) {
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    if (src.startsWith('<!--', i)) {
      const close = src.indexOf('-->', i + 4);
      const end = close === -1 ? src.length : close + 3;
      pushToken(tokens, 'cm', src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i + 2);
      const end = nl === -1 ? src.length : nl;
      pushToken(tokens, 'cm', src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2);
      const end = close === -1 ? src.length : close + 2;
      pushToken(tokens, 'cm', src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === '"' || src[i] === "'" || src[i] === '`') {
      const end = readQuoted(src, i, src[i]);
      pushToken(tokens, 'str', src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === '<') {
      const parsedTag = tryTokenizeHtmlTag(src, i);
      if (parsedTag) {
        for (const t of parsedTag.tokens) {
          pushToken(tokens, t.type, t.value);
        }
        i = parsedTag.end;
        continue;
      }
      pushToken(tokens, 'plain', '<');
      i += 1;
      continue;
    }

    if (/[0-9]/.test(src[i]) && (i === 0 || !/[A-Za-z0-9_$]/.test(src[i - 1]))) {
      const numMatch = src.slice(i).match(/^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/);
      if (numMatch) {
        pushToken(tokens, 'num', numMatch[0]);
        i += numMatch[0].length;
        continue;
      }
    }

    if (/[A-Za-z_$]/.test(src[i])) {
      const idMatch = src.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      if (idMatch) {
        const word = idMatch[0];
        const nextChar = src[i + word.length];
        if (JS_KEYWORDS.has(word)) {
          pushToken(tokens, 'kw', word);
        } else if (nextChar === '(') {
          pushToken(tokens, 'fn', word);
        } else {
          pushToken(tokens, 'plain', word);
        }
        i += word.length;
        continue;
      }
    }

    pushToken(tokens, 'plain', src[i]);
    i += 1;
  }

  return tokens;
}

function tokenizeCss(src) {
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    if (src[i] === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2);
      const end = close === -1 ? src.length : close + 2;
      pushToken(tokens, 'cm', src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === '"' || src[i] === "'") {
      const end = readQuoted(src, i, src[i]);
      pushToken(tokens, 'str', src.slice(i, end));
      i = end;
      continue;
    }

    if (src[i] === '@') {
      const atMatch = src.slice(i).match(/^@[A-Za-z-]+/);
      if (atMatch) {
        pushToken(tokens, 'kw', atMatch[0]);
        i += atMatch[0].length;
        continue;
      }
    }

    if (src[i] === ':' && /[a-z-]/.test(src[i + 1] || '')) {
      const pseudoMatch = src.slice(i).match(/^::?[A-Za-z-]+/);
      if (pseudoMatch) {
        pushToken(tokens, 'fn', pseudoMatch[0]);
        i += pseudoMatch[0].length;
        continue;
      }
    }

    if (src[i] === '-' && src[i + 1] === '-') {
      const varMatch = src.slice(i).match(/^--[A-Za-z0-9_-]+/);
      if (varMatch) {
        pushToken(tokens, 'attr', varMatch[0]);
        i += varMatch[0].length;
        continue;
      }
    }

    if (/[0-9]/.test(src[i]) && (i === 0 || !/[A-Za-z0-9_-]/.test(src[i - 1]))) {
      const numMatch = src.slice(i).match(/^\d+(?:\.\d+)?(?:px|rem|em|fr|s|ms|%)?/);
      if (numMatch) {
        pushToken(tokens, 'num', numMatch[0]);
        i += numMatch[0].length;
        continue;
      }
    }

    if (/[A-Za-z-]/.test(src[i])) {
      const propMatch = src.slice(i).match(/^([A-Za-z-]+)(\s*:\s*)/);
      if (propMatch && !src.slice(i + propMatch[1].length).startsWith('::')) {
        const prev = i > 0 ? src[i - 1] : '';
        if (prev === '' || prev === ' ' || prev === '\t' || prev === '\n' || prev === '{' || prev === ';') {
          pushToken(tokens, 'key', propMatch[1]);
          pushToken(tokens, 'plain', propMatch[2]);
          i += propMatch[0].length;
          continue;
        }
      }

      const wordMatch = src.slice(i).match(/^[A-Za-z-]+/);
      if (wordMatch) {
        const word = wordMatch[0];
        if (src[i + word.length] === '(') {
          pushToken(tokens, 'fn', word);
        } else {
          pushToken(tokens, 'plain', word);
        }
        i += word.length;
        continue;
      }
    }

    pushToken(tokens, 'plain', src[i]);
    i += 1;
  }

  return tokens;
}

const OK_JSON_STRINGS = new Set(['Covered by Cutoff', 'ENFORCED (Native)']);
const DENY_JSON_STRINGS = new Set(['Model Gap (Blind Spot)', 'NOT ENFORCED']);

function tokenizeJson(src) {
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    if (src[i] === '"') {
      const end = readQuoted(src, i, '"');
      const raw = src.slice(i, end);
      let j = end;
      while (j < src.length && (src[j] === ' ' || src[j] === '\t')) j += 1;
      if (src[j] === ':') {
        pushToken(tokens, 'key', raw);
      } else {
        const inner = raw.slice(1, -1);
        if (OK_JSON_STRINGS.has(inner)) {
          pushToken(tokens, 'ok', raw);
        } else if (DENY_JSON_STRINGS.has(inner)) {
          pushToken(tokens, 'deny', raw);
        } else {
          pushToken(tokens, 'str', raw);
        }
      }
      i = end;
      continue;
    }

    if ((src[i] === '-' && /[0-9]/.test(src[i + 1] || '')) || /[0-9]/.test(src[i])) {
      const numMatch = src.slice(i).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (numMatch) {
        pushToken(tokens, 'num', numMatch[0]);
        i += numMatch[0].length;
        continue;
      }
    }

    if (/[a-z]/.test(src[i]) && (i === 0 || !/[A-Za-z0-9_]/.test(src[i - 1]))) {
      const kwMatch = src.slice(i).match(/^(?:true|false|null)\b/);
      if (kwMatch) {
        pushToken(tokens, 'kw', kwMatch[0]);
        i += kwMatch[0].length;
        continue;
      }
    }

    pushToken(tokens, 'plain', src[i]);
    i += 1;
  }

  return tokens;
}

const WIRE_INLINE_PATTERN =
  /(\[[^\n\]]+\]|"(?:[^"\\]|\\.)*"|(?:\/(?:api|probe)\/[^\s,;)"']+|https?:\/\/[^\s,;)"']+)|\b(?:HTTP\/1\.[01]|HTTP|GET|HEAD|POST|DELETE|POSTMESSAGE|ALLOWLIST_PROBE_RESULT|200|204|403|404|405|500|OK|true|false)\b)/g;

function classifyWireMatch(text) {
  if (text.startsWith('[')) return 'cm';
  if (text.startsWith('"') || text.startsWith('/api/') || text.startsWith('/probe/') || text.startsWith('http')) {
    return 'str';
  }
  if (text === '200' || text === '204' || text === 'OK' || text === 'true') return 'ok';
  if (text === '403' || text === '404' || text === '405' || text === '500' || text === 'false') return 'deny';
  return 'kw';
}

function tokenizeWireLine(tokens, line) {
  let cursor = 0;
  const headerMatch = line.match(
    /^(\s*)((?:Connection-Allowlist|Reporting-Endpoints|Content-Security-Policy|Cache-Control|Content-Type|connection-allowlist|reporting-endpoints|content-security-policy|content-type|enforced|detail|Parsed UA|Catalog entries|ReportingObserver connection-allowlist reports|fetch\(\/api\/probe-noop\) status):)/
  );
  if (headerMatch) {
    pushToken(tokens, 'plain', headerMatch[1]);
    pushToken(tokens, 'hdr', headerMatch[2]);
    cursor = headerMatch[0].length;
  }

  const rest = line.slice(cursor);
  WIRE_INLINE_PATTERN.lastIndex = 0;
  let lastIdx = 0;
  let match;
  while ((match = WIRE_INLINE_PATTERN.exec(rest)) !== null) {
    if (match.index > lastIdx) {
      pushToken(tokens, 'plain', rest.slice(lastIdx, match.index));
    }
    pushToken(tokens, classifyWireMatch(match[0]), match[0]);
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < rest.length) {
    pushToken(tokens, 'plain', rest.slice(lastIdx));
  }
}

function tokenizeWire(src) {
  const tokens = [];
  const lines = src.split('\n');
  for (let idx = 0; idx < lines.length; idx += 1) {
    if (idx > 0) pushToken(tokens, 'plain', '\n');
    tokenizeWireLine(tokens, lines[idx]);
  }
  return tokens;
}

export function detectLanguage(source) {
  const src = String(source ?? '');
  const trimmed = src.trim();
  if (!trimmed) return 'plain';

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      if (trimmed.startsWith('{') && /^\{\s*(?:"[^"]+"\s*:|\})/.test(trimmed)) {
        return 'json';
      }
    }
  }

  if (
    /^HTTP\/1\.[01]\s+\d{3}/m.test(trimmed) ||
    /^\[\d{4}-\d{2}-\d{2}T/m.test(trimmed) ||
    /^(?:Connection-Allowlist|Reporting-Endpoints|connection-allowlist|reporting-endpoints):/m.test(trimmed)
  ) {
    return 'wire';
  }

  if (
    /(?:^|\n)\s*(?:@[a-z-]+|\.[A-Za-z_-][^{;\n]*\{|[a-z]+\[[^\]]+\]\s*\{)/.test(trimmed) &&
    !/(?:^|\n)\s*(?:const|let|var|function|import|export|if|for|class|window|document)\b/.test(trimmed)
  ) {
    return 'css';
  }

  if (
    /(?:^|\n)\s*(?:export\s|import\s|const\s|let\s|async\s|function\s|await\s|for\s*\(|if\s*\(|class\s|window\.|document\.|navigator\.|navigation\.|dialog\.|btn\.|new\s|\/\/|<!--|<[A-Za-z][A-Za-z0-9-]*[\s>])/.test(
      src
    )
  ) {
    return 'js';
  }

  return 'plain';
}

export function tokenizeCode(source, language = 'auto') {
  const src = String(source ?? '');
  if (!src) return [];
  const lang = language === 'auto' ? detectLanguage(src) : language;
  if (lang === 'json') return tokenizeJson(src);
  if (lang === 'wire') return tokenizeWire(src);
  if (lang === 'css') return tokenizeCss(src);
  if (lang === 'js') return tokenizeJsAndMarkup(src);
  return [{ type: 'plain', value: src }];
}

export function highlightElement(codeEl, sourceText, language = 'auto') {
  if (!codeEl) return;
  const text =
    sourceText === undefined || sourceText === null
      ? codeEl.textContent ?? ''
      : String(sourceText);
  const effectiveLang =
    language === 'auto' ? codeEl.dataset?.lang || 'auto' : language;
  const tokens = tokenizeCode(text, effectiveLang);
  const doc = codeEl.ownerDocument;
  const fragment = doc.createDocumentFragment();

  for (const token of tokens) {
    if (token.type === 'plain') {
      fragment.appendChild(doc.createTextNode(token.value));
    } else {
      const span = doc.createElement('span');
      span.className = `hl-${token.type}`;
      span.textContent = token.value;
      fragment.appendChild(span);
    }
  }

  codeEl.replaceChildren(fragment);
  if (codeEl.dataset) {
    codeEl.dataset.highlighted = 'true';
  }
}
