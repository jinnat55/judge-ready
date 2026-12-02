import { describe, expect, it } from 'vitest';
import { checkReadme, countWords, findReadmePath, parseReadmeSections } from './readme';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

const MD = `Intro line before headings.

# My App

Some text.

\`\`\`bash
# not a heading
npm run dev
\`\`\`

## Getting [Started](https://x.io)
Steps

Setext Title
============
body
`;

describe('readme parsing', () => {
  it('finds the root README case-insensitively, preferring README.md', () => {
    expect(findReadmePath(makeSnapshot({ 'readme.MD': 'x', 'docs/README.md': 'y' }))).toBe('readme.MD');
    expect(findReadmePath(makeSnapshot({ 'src/a.ts': '' }))).toBeNull();
  });
  it('splits sections, ignores headings in code fences, strips link markup', () => {
    const s = parseReadmeSections(MD);
    expect(s.map((x) => [x.level, x.heading, x.slug])).toEqual([
      [0, '', ''],
      [1, 'My App', 'my-app'],
      [2, 'Getting Started', 'getting-started'],
      [1, 'Setext Title', 'setext-title'],
    ]);
    expect(s[1]!.body).toContain('npm run dev');
    expect(s[1]!.startLine).toBe(3);
  });
  it('omits an empty preamble', () => {
    expect(parseReadmeSections('# A\nb')[0]!.level).toBe(1);
  });
  it('counts words without code blocks', () => {
    expect(countWords('one two\n```\nthree four five\n```\n[six](http://x.y)')).toBe(3);
  });
});

describe('checkReadme', () => {
  const rule = makeRule('readme', { minWords: 20 });
  const run = (md: string | null, r = rule) => {
    const files: Record<string, string> = md === null ? {} : { 'README.md': md };
    const snap = makeSnapshot(files);
    const facts = md === null ? {} : { readmePath: 'README.md', readmeSections: parseReadmeSections(md), readmeWordCount: countWords(md) };
    return checkReadme(makeCtx(snap, facts, r));
  };
  const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

  it('fail when facts.readmePath is null', () => expect(run(null).status).toBe('fail'));
  it('warn when readmeWordCount < params.minWords (default 80)', () => {
    expect(run('# A\nshort').status).toBe('warn');
    expect(run(`# A\n${words(30)}`, makeRule('readme')).status).toBe('warn'); // default 80
  });
  it('warn when no problem heading and preamble < 30 words', () => {
    const out = run(`# Title\n${words(10)}\n## Usage\n${words(40)}`);
    expect(out.status).toBe('warn');
    expect(out.message).toMatch(/problem/i);
  });
  it('pass otherwise, message "README found (N words, M sections)."', () => {
    const md = `# Title\n${words(35)}\n## Usage\n${words(10)}`;
    const out = run(md);
    expect(out.status).toBe('pass');
    expect(out.message).toBe(`README found (${countWords(md)} words, 2 sections).`);
    expect(run(`# T\n## About\n${words(40)}`).status).toBe('pass');
  });
  it('is exported', () => expect(typeof checkReadme).toBe('function'));
});

describe('readme edge cases', () => {
  it('handles CRLF, tilde fences and rst plain mode', () => {
    expect(parseReadmeSections('# A\r\nbody\r\n~~~\r\n# no\r\n~~~\r\n## B').map((x) => x.heading)).toEqual(['A', 'B']);
    expect(parseReadmeSections('Title\n=====\ntext', { plain: true })).toHaveLength(1);
    expect(parseReadmeSections('')).toEqual([]);
  });
  it('does not treat a bullet list followed by --- as a heading', () => {
    expect(parseReadmeSections('# A\n- item\n---\ntext').map((x) => x.heading)).toEqual(['A']);
  });
});
