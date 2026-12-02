import { describe, expect, it } from 'vitest';
import { formatRepoRef, parseRepoUrl } from './parseRepoUrl';
import { JudgeReadyError } from '../errors';

describe('parseRepoUrl', () => {
  it.each([
    ['jinnat55/judge-ready', { owner: 'jinnat55', repo: 'judge-ready' }],
    ['https://github.com/jinnat55/judge-ready', { owner: 'jinnat55', repo: 'judge-ready' }],
    ['http://www.github.com/jinnat55/judge-ready/', { owner: 'jinnat55', repo: 'judge-ready' }],
    ['github.com/jinnat55/judge-ready', { owner: 'jinnat55', repo: 'judge-ready' }],
    ['  https://github.com/Owner-1/My.Repo_x.git  ', { owner: 'Owner-1', repo: 'My.Repo_x' }],
    ['https://github.com/a/b?tab=readme#top', { owner: 'a', repo: 'b' }],
    ['git@github.com:jinnat55/judge-ready.git', { owner: 'jinnat55', repo: 'judge-ready' }],
    ['https://github.com/a/b/issues/12', { owner: 'a', repo: 'b' }],
    ['https://github.com/a/b/tree/dev', { owner: 'a', repo: 'b', ref: 'dev' }],
    ['https://github.com/a/b/tree/main/packages/web', { owner: 'a', repo: 'b', ref: 'main', subPath: 'packages/web' }],
    ['https://github.com/a/b/blob/main/src/app/main.ts', { owner: 'a', repo: 'b', ref: 'main', subPath: 'src/app' }],
    ['https://github.com/a/b/blob/main/README.md', { owner: 'a', repo: 'b', ref: 'main' }],
  ])('parses %s', (input, expected) => {
    expect(parseRepoUrl(input)).toEqual(expected);
  });

  it.each([
    [''],
    ['   '],
    ['https://gitlab.com/a/b'],
    ['https://gist.github.com/a/123'],
    ['https://github.com/jinnat55'],
    ['https://github.com/settings/profile'],
    ['https://github.com/-bad/repo'],
    ['https://github.com/a/..'],
    ['not a url at all'],
    ['ftp://github.com/a/b'],
  ])('rejects %j with invalid-url', (input) => {
    try {
      parseRepoUrl(input);
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(JudgeReadyError);
      expect((e as JudgeReadyError).code).toBe('invalid-url');
      expect((e as JudgeReadyError).message.length).toBeGreaterThan(10);
    }
  });

  it('formats a ref', () => {
    expect(formatRepoRef({ owner: 'a', repo: 'b', ref: 'x' })).toBe('a/b');
  });
});
