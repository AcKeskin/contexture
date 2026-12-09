#!/usr/bin/env node
// Check that a quote is really on the page it is credited to, before an Adapt
// note or a plan leans on it. From Amcrumbs/research-for-me kb.py find/check
// (MIT, read 2026-12-07).
//
//   node quote-check.mjs find  <url|file> <word> [word...]   sentences holding every word, to copy one exactly
//   node quote-check.mjs check <url|file> "<quote>"          exit 0 found, 1 not on the page, 2 page not read
//
// The match ignores case, markup, extra spaces and curly quotes or dashes, nothing else.

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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

async function read(source) {
  if (!/^https?:\/\//i.test(source)) return readFileSync(source, 'utf8');
  const res = await fetch(source, { headers: { 'user-agent': 'quote-check' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function main([cmd, source, ...rest]) {
  if (!['find', 'check'].includes(cmd) || !source || !rest.length) {
    console.error('usage: quote-check.mjs find <url|file> <word...> | check <url|file> "<quote>"');
    process.exit(2);
  }
  let text;
  try {
    text = pageText(await read(source));
  } catch (e) {
    console.error(`could not read ${source}: ${e.message}`);
    process.exit(2);
  }
  if (cmd === 'find') {
    const hits = sentencesWith(text, rest);
    for (const s of hits.slice(0, 10)) console.log(`- ${s}`);
    if (!hits.length) console.log('no sentence holds every word');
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
