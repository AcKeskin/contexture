#!/usr/bin/env node
// Check that a quote is really on the page it is credited to, before an Adapt
// note or a plan leans on it. From Amcrumbs/research-for-me kb.py find/check
// (MIT, read 2026-12-07).
//
//   node quote-check.mjs find  <url|file> <word> [word...]   sentences holding every word, to copy one exactly; exit 1 if none
//   node quote-check.mjs check <url|file> "<quote>"          exit 0 found, 1 not on the page, 2 page not read
//   node quote-check.mjs urls  <url> [url...]                 does each cited URL open; exit 1 if any is broken
//
// The match ignores case, markup, extra spaces and curly quotes or dashes, nothing else.

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Under this many characters of text, a page is a shell (drawn by JavaScript), not an answer.
const MIN_TEXT = 80;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"' };

// Page text: markup out, entities decoded, one line per block element. Plain text
// and Markdown keep paragraphs, list items and headings as lines, and join soft-wrapped ones.
export function pageText(html) {
  if (!/<(html|body|p|div|span|h[1-6]|li)\b/i.test(html)) {
    return html.replace(/\r/g, '').replace(/\n(?!\s*\n|\s*([-*+>#|]|\d+[.)])\s)/g, ' ').replace(/[^\S\n]+/g, ' ').replace(/ *\n\s*/g, '\n').trim();
  }
  return html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/<\/?(p|div|li|h[1-6]|tr|td|th|br|pre|blockquote|section|article|ul|ol|table|header|footer|nav|main)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n\s*/g, '\n')
    .trim();
}

// What both sides are compared as.
export function normal(text) {
  return text
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export const hasQuote = (text, quote) => normal(quote).length > 0 && normal(text).includes(normal(quote));

export function sentencesWith(text, words) {
  const want = words.map(normal).filter(Boolean);
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && want.every((w) => normal(s).includes(w)));
}

// A cited URL: ok, broken (gone or never there), or unchecked (the site would not say).
export function classify(status) {
  if (status >= 200 && status < 400) return 'ok';
  if (status === 404 || status === 410) return 'broken';
  return 'unchecked';
}

// A fetch that failed: only "no such host" is broken, and only with no proxy in
// between, since a proxy that refuses a host can look the same. Anything else
// (reset, TLS, refused) says nothing about the page.
export function classifyError(code, viaProxy) {
  return code === 'ENOTFOUND' && !viaProxy ? 'broken' : 'unchecked';
}

const VIA_PROXY = Boolean(process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy);

async function urlStatus(url) {
  try {
    const res = await fetch(url, { headers: { 'user-agent': 'quote-check' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    await res.body?.cancel();
    return { url, verdict: classify(res.status), why: `HTTP ${res.status}` };
  } catch (e) {
    if (e.name === 'TimeoutError') return { url, verdict: 'unchecked', why: 'timed out' };
    const code = e.cause?.code || e.message;
    return { url, verdict: classifyError(code, VIA_PROXY), why: code };
  }
}

async function read(source) {
  if (!/^https?:\/\//i.test(source)) return readFileSync(source, 'utf8');
  const res = await fetch(source, { headers: { 'user-agent': 'quote-check' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function main([cmd, source, ...rest]) {
  if (cmd === 'urls' && source) {
    const results = await Promise.all([source, ...rest].map(urlStatus));
    for (const r of results) console.log(`${r.verdict} ${r.url} (${r.why})`);
    if (results.some((r) => r.verdict === 'broken')) process.exitCode = 1;
    return;
  }
  if (!['find', 'check'].includes(cmd) || !source || !rest.length) {
    console.error('usage: quote-check.mjs find <url|file> <word...> | check <url|file> "<quote>" | urls <url...>');
    process.exit(2);
  }
  let text;
  try {
    text = pageText(await read(source));
    // A page drawn by JavaScript arrives as a shell with a title and no body text.
    if (text.trim().length < MIN_TEXT) throw new Error(`only ${text.trim().length} characters of text; the page may need JavaScript (try its .md, raw or print version)`);
  } catch (e) {
    console.error(`could not read ${source}: ${e.message}`);
    process.exit(2);
  }
  if (cmd === 'find') {
    const hits = sentencesWith(text, rest);
    for (const s of hits.slice(0, 10)) console.log(`- ${s}`);
    if (!hits.length) {
      console.log('no sentence holds every word');
      process.exitCode = 1;
    }
    if (hits.length > 10) console.log(`... ${hits.length - 10} more; add a word`);
    return;
  }
  const quote = rest.join(' ');
  if (hasQuote(text, quote)) console.log('found');
  else {
    console.log('not on the page');
    process.exitCode = 1;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
