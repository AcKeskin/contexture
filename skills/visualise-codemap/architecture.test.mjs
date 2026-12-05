// node --test skills/visualise-codemap/architecture.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brief, check, draft, renderHtml, renderMarkdown, sectionsOf } from './architecture.mjs';

const cls = (name, file, extra = {}) => ({ name, kind: 'class', file, extends: [], implements: [], fields: [], methods: [], ...extra });
const json = {
  project: 'flow',
  files: {
    'src/codec/encoder.h': { lang: 'cpp-header', imports: ['src/platform/pipe.h'], importedBy: ['src/app/main.cpp'], purpose: 'Encoder interface' },
    'src/codec/h264.h': { lang: 'cpp-header', imports: ['src/codec/encoder.h'] },
    'src/codec/av1/av1.h': { lang: 'cpp-header', imports: ['src/codec/encoder.h'] },
    'src/platform/pipe.h': { lang: 'cpp-header', importedBy: ['src/codec/encoder.h'] },
    'src/app/main.cpp': { lang: 'cpp-impl', imports: ['src/codec/encoder.h'] },
    'src/app/app.h': { lang: 'cpp-header' },
    'tests/encoder_test.cpp': { lang: 'cpp-impl', isTest: true, imports: ['src/codec/encoder.h'] },
    'CMakeLists.txt': { lang: 'other' },
    'README.md': { lang: 'markdown' },
  },
  classes: [
    cls('IEncoder', 'src/codec/encoder.h', { kind: 'interface', signatures: [{ name: 'encode', params: [{ name: 'f', type: 'Frame' }], returns: 'bool', abstract: true }] }),
    cls('H264Encoder', 'src/codec/h264.h', { implements: ['IEncoder'], methods: ['encode'], fields: [{ name: 'pipe_', type: 'std::unique_ptr<Pipe>', types: ['Pipe'], owns: true, access: 'private' }] }),
    cls('Av1Encoder', 'src/codec/av1/av1.h', { implements: ['IEncoder'], methods: ['encode'] }),
    cls('Pipe', 'src/platform/pipe.h'),
    cls('PipeReader', 'src/platform/pipe.h'),
    cls('PipeWriter', 'src/platform/pipe.h'),
    cls('App', 'src/app/app.h'),
    cls('Session', 'src/app/app.h'),
    cls('Config', 'src/app/app.h'),
    cls('formatter<Tuple, Char>', 'src/app/app.h'),
    cls('EncoderTest', 'tests/encoder_test.cpp'),
  ],
};

test('sections: a folder with few types joins its parent, tests are left out, deps come from imports', () => {
  const s = sectionsOf(json);
  assert.deepEqual(s.map((x) => x.id), ['src-app', 'src-codec', 'src-platform']);
  const codec = s.find((x) => x.id === 'src-codec');
  assert.deepEqual(codec.classes.map((c) => c.name).sort(), ['Av1Encoder', 'H264Encoder', 'IEncoder']);
  assert.deepEqual([...codec.dependsOn.keys()], ['src/platform/']);
  assert.deepEqual([...s.find((x) => x.id === 'src-app').dependsOn.keys()], ['src/codec/']);
});

test('draft: TODOs to write, layers from the bottom, a class diagram per section', () => {
  const d = draft(json, { commit: 'abc1234', branch: 'main', repo: 'o/flow' });
  assert.equal(d.commit, 'abc1234');
  assert.match(d.lede, /^TODO/);
  assert.deepEqual(d.layers.map((l) => [l.name, l.sections]), [['base', ['src-platform']], ['level 2', ['src-codec']], ['top', ['src-app']]]);
  const codec = d.sections.find((s) => s.id === 'src-codec');
  assert.deepEqual(codec.uses, ['src-platform']);
  assert.deepEqual(codec.usedBy, ['src-app']);
  const m = codec.diagrams[0].mermaid;
  assert.match(m, /^classDiagram/);
  assert.match(m, /IEncoder <\|\.\. H264Encoder/);
  assert.match(m, /H264Encoder \*-- Pipe/);
  assert.match(m, /\+encode\(Frame\)\* bool/);
  assert.match(d.modules.mermaid, /src_app -->\|1\| src_codec/);
});

test('check: TODOs and unknown ids are problems; names not in the codemap are warnings', () => {
  const d = draft(json, {});
  assert.match(check(d, json).problems[0], /still to write \(TODO\): lede, overview\.text/);
  const done = JSON.parse(JSON.stringify(d).replace(/TODO/g, 'done'));
  done.sections[0].uses = ['nope'];
  done.sections[1].diagrams.push({ title: '', caption: '', mermaid: [
    'classDiagram',
    '  class IEncoder {',
    '    +encode(Frame) bool',
    '    +flushAll() void',
    '  }',
    '  class Ghost',
    '  class encoders {',
    '    <<group>>',
    '    H264Encoder',
    '  }',
    '  class formatter_Tuple__Char_',
    '  class pipe_h',
    '  IEncoder <|.. encoders',
  ].join('\n') });
  const { problems, warnings } = check(done, json);
  assert.deepEqual(problems, ['section src-app: uses names unknown section "nope"']);
  assert.ok(warnings.some((w) => /IEncoder has no method flushAll/.test(w)));
  assert.ok(warnings.some((w) => /Ghost is not a type in codemap\.json/.test(w)));
  assert.ok(!warnings.some((w) => /encoders|formatter_|pipe_h/.test(w)), warnings.join('\n'));
});

test('check: a diagram that is not Mermaid or has unbalanced braces stops the render', () => {
  const d = JSON.parse(JSON.stringify(draft(json, {})).replace(/TODO/g, 'done'));
  d.overview.mermaid = '```mermaid\nflowchart LR\n```';
  d.sections[0].diagrams = [{ mermaid: 'classDiagram\n  class A {\n' }];
  const { problems } = check(d, json);
  assert.ok(problems.some((p) => /overview: no code fences/.test(p)));
  assert.ok(problems.some((p) => /overview: starts with "```mermaid"/.test(p)));
  assert.ok(problems.some((p) => /src-app#1: unbalanced/.test(p)));
});

test('brief: build files to read, each file in its deepest section, changed files by section', () => {
  const d = draft(json, { commit: 'abc1234' });
  const b = brief(json, d, ['src/codec/av1/av1.h', 'src/codec/h264.h', 'docs/x.md']);
  assert.match(b, /Read first[^\n]*\n- README\.md\n- CMakeLists\.txt/);
  assert.match(b, /Changed since the doc's commit abc1234: 3 files\.\n- src-codec: 2 files\n- \(no section\): 1 files/);
  assert.match(b, /## src-codec: src\/codec\/ \(3 files\) -> src-platform/);
  assert.match(b, /interface IEncoder \| 1 methods/);
  assert.match(b, /class H264Encoder : IEncoder \| owns Pipe/);
});

test('render: escaped text, inline code, section links, layer cards and Markdown', () => {
  const d = draft(json, { commit: 'abc1234', branch: 'main', repo: 'o/flow' });
  d.lede = 'Uses `IEncoder` <b>';
  const html = renderHtml(d, { zoom: '/*zoom*/' });
  assert.match(html, /<div class="eyebrow">o\/flow · main at abc1234<\/div>/);
  assert.match(html, /Uses <code>IEncoder<\/code> &lt;b&gt;/);
  assert.match(html, /Uses <a href="#s-src-codec">src\/codec<\/a>\./);
  assert.match(html, /<div class="maplayer">base<\/div>\n<div class="map"><a href="#s-src-platform">/);
  assert.match(html, /<pre class="mermaid">classDiagram/);
  assert.match(html, /\/\*zoom\*\//);
  const md = renderMarkdown(d);
  assert.match(md, /^# flow architecture\n\n_o\/flow · main at abc1234_/);
  assert.match(md, /- \*\*top:\*\* src\/app/);
  assert.match(md, /```mermaid\nclassDiagram/);
});
