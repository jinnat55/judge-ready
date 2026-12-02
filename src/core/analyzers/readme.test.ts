import { describe, expect, it } from 'vitest';
import { checkReadme, countWords, findReadmePath, parseReadmeSections } from './readme';
import { makeSnapshot } from '../testing/makeSnapshot';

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
  it.skip('finds the root README case-insensitively, preferring README.md', () => {
    expect(findReadmePath(makeSnapshot({ 'readme.MD': 'x', 'docs/README.md': 'y' }))).toBe('readme.MD');
    expect(findReadmePath(makeSnapshot({ 'src/a.ts': '' }))).toBeNull();
  });
  it.skip('splits sections, ignores headings in code fences, strips link markup', () => {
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
  it.skip('omits an empty preamble', () => {
    expect(parseReadmeSections('# A\nb')[0]!.level).toBe(1);
  });
  it.skip('counts words without code blocks', () => {
    expect(countWords('one two\n```\nthree four five\n```\n[six](http://x.y)')).toBe(3);
  });
});

describe('checkReadme', () => {
  it.todo('fail when facts.readmePath is null');
  it.todo('warn when readmeWordCount < params.minWords (default 80)');
  it.todo('warn when no problem heading and preamble < 30 words');
  it.todo('pass otherwise, message "README found (N words, M sections)."');
  it.skip('is exported', () => expect(typeof checkReadme).toBe('function'));
});
