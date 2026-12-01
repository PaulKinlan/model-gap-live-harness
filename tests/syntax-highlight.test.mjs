import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectLanguage, tokenizeCode } from '../public/lib/syntax-highlight.js';
import { FEATURE_CATALOG } from '../public/lib/feature-catalog.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

describe('CSP-safe syntax highlighter', () => {
  it('tokenizes JS + HTML snippets losslessly with expected token classes', () => {
    const sample = [
      '<!-- 1. Page HTML Setup (public/index.html) -->',
      '<button commandfor="confirm-dialog" command="show-modal">Open</button>',
      '// Relational comparison must not misparse as an HTML tag',
      'const gap = available < total && count >= 5;',
      'const res = await fetch("/probe/allowlist", { cache: "no-store" });'
    ].join('\n');

    assert.equal(detectLanguage(sample), 'js');
    const tokens = tokenizeCode(sample, 'js');
    assert.equal(tokens.map((t) => t.value).join(''), sample);

    const types = new Set(tokens.map((t) => t.type));
    assert.ok(types.has('cm'), 'Expected comments highlighted');
    assert.ok(types.has('tag'), 'Expected HTML tags highlighted');
    assert.ok(types.has('attr'), 'Expected HTML attributes highlighted');
    assert.ok(types.has('str'), 'Expected strings highlighted');
    assert.ok(types.has('kw'), 'Expected JS keywords highlighted');
    assert.ok(types.has('num'), 'Expected numbers highlighted');
    assert.ok(types.has('fn'), 'Expected function calls highlighted');

    const totalToken = tokens.find((t) => t.value.includes('total'));
    assert.equal(totalToken?.type, 'plain');
  });

  it('tokenizes CSS rules and at-rules losslessly', () => {
    const sample = [
      '.card-host { container: card / inline-size; }',
      '@container card (inline-size >= 420px) {',
      '  .card-body { display: grid; grid-template-columns: 1fr 2fr; }',
      '}'
    ].join('\n');

    assert.equal(detectLanguage(sample), 'css');
    const tokens = tokenizeCode(sample, 'css');
    assert.equal(tokens.map((t) => t.value).join(''), sample);
    assert.ok(tokens.some((t) => t.type === 'kw' && t.value === '@container'));
    assert.ok(tokens.some((t) => t.type === 'key' && t.value === 'container'));
    assert.ok(tokens.some((t) => t.type === 'num' && t.value === '420px'));
  });

  it('tokenizes JSON snapshots losslessly with status emphasis', () => {
    const sample = JSON.stringify(
      {
        cutoffDate: '2024-06',
        gapCount: 12,
        covered: 'Covered by Cutoff',
        blindSpot: 'Model Gap (Blind Spot)',
        enforced: false
      },
      null,
      2
    );

    assert.equal(detectLanguage(sample), 'json');
    const tokens = tokenizeCode(sample, 'json');
    assert.equal(tokens.map((t) => t.value).join(''), sample);
    assert.ok(tokens.some((t) => t.type === 'key' && t.value === '"cutoffDate"'));
    assert.ok(tokens.some((t) => t.type === 'num' && t.value === '12'));
    assert.ok(tokens.some((t) => t.type === 'ok' && t.value === '"Covered by Cutoff"'));
    assert.ok(tokens.some((t) => t.type === 'deny' && t.value === '"Model Gap (Blind Spot)"'));
    assert.ok(tokens.some((t) => t.type === 'kw' && t.value === 'false'));
  });

  it('tokenizes HTTP wire logs and Connection-Allowlist responses losslessly', () => {
    const sample = [
      '[2026-12-01T23:00:00.000Z] GET /probe/allowlist (Edge HTTP Headers)',
      'HTTP 200 OK',
      'connection-allowlist: (); report-to=gap-probe',
      'reporting-endpoints: gap-probe="https://example.workers.dev/api/probe-noop"',
      'enforced: false'
    ].join('\n');

    assert.equal(detectLanguage(sample), 'wire');
    const tokens = tokenizeCode(sample, 'wire');
    assert.equal(tokens.map((t) => t.value).join(''), sample);
    assert.ok(tokens.some((t) => t.type === 'cm' && t.value.startsWith('[2026-')));
    assert.ok(tokens.some((t) => t.type === 'hdr' && t.value === 'connection-allowlist:'));
    assert.ok(tokens.some((t) => t.type === 'ok' && t.value === '200'));
    assert.ok(tokens.some((t) => t.type === 'deny' && t.value === 'false'));
  });

  it('tokenizes all 25 catalog stale and native code patterns losslessly', () => {
    for (const entry of FEATURE_CATALOG) {
      const staleTokens = tokenizeCode(entry.staleModelPattern, 'auto');
      assert.equal(
        staleTokens.map((t) => t.value).join(''),
        entry.staleModelPattern,
        `${entry.id} staleModelPattern must tokenize losslessly`
      );
      const nativeTokens = tokenizeCode(entry.nativePattern, 'auto');
      assert.equal(
        nativeTokens.map((t) => t.value).join(''),
        entry.nativePattern,
        `${entry.id} nativePattern must tokenize losslessly`
      );
    }
  });

  it('keeps public client scripts and HTML free of unsafe HTML/script sinks', () => {
    const files = [
      'public/app.js',
      'public/lib/feature-catalog.js',
      'public/lib/syntax-highlight.js'
    ];
    const jsSinkRe =
      /\b(innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|createContextualFragment|document\.write)\b|\beval\s*\(|\bnew\s+Function\b/;
    for (const rel of files) {
      const src = fs.readFileSync(path.join(root, rel), 'utf8');
      assert.equal(jsSinkRe.test(src), false, `${rel} must not contain unsafe HTML/script sinks`);
    }

    const htmlSrc = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
    assert.equal(/\bon[a-z]+\s*=/i.test(htmlSrc), false, 'index.html must not contain inline on* event handlers');
    assert.equal(/\bsrcdoc\s*=/i.test(htmlSrc), false, 'index.html must not use srcdoc');
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(htmlSrc), false, 'index.html must not contain inline <script>');
  });
});
