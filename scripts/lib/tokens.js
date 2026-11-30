'use strict';
// Token counter for the cost scripts. Uses a BPE tokenizer when one is installed,
// else chars/4; `name` says which, so a report never hides its method.

function resolveTokenizer() {
  try {
    const { encode } = require('gpt-tokenizer');
    return { name: 'BPE (gpt-tokenizer, o200k_base)', count: (t) => encode(t).length, bpe: true };
  } catch {}
  try {
    const { get_encoding } = require('@dqbd/tiktoken');
    const enc = get_encoding('o200k_base');
    return { name: 'BPE (@dqbd/tiktoken, o200k_base)', count: (t) => enc.encode(t).length, bpe: true };
  } catch {}
  return {
    name: 'chars/4 heuristic (no BPE tokenizer installed; words/0.75 cross-check shown)',
    count: (t) => Math.ceil(t.length / 4),
    bpe: false,
  };
}

module.exports = { resolveTokenizer };
