import type { AnalyzerId, RepoFacts, RepoSnapshot } from '../types';
import { docFiles } from './util';

/**
 * "Where did this check look?" for every analyzer. Used by the engine so that a FAIL or UNKNOWN finding still names the
 * files, headings and metadata that were searched (evidence only lists what WAS found). Pure; never throws.
 */
export function whereChecked(analyzerId: AnalyzerId, snapshot: RepoSnapshot, facts: RepoFacts): string[] {
  const docs = docFiles(snapshot).map(([p]) => p);
  const readme = facts.readmePath ? [facts.readmePath] : ['no README found at the repository root'];
  const docsOrReadme = docs.length > 0 ? docs : readme;
  const filesRead = Object.keys(snapshot.files);
  const manifests = filesRead.filter((p) => /(^|\/)(package\.json|requirements[^/]*\.txt|pyproject\.toml|Pipfile)$/i.test(p));
  const headings = (re: RegExp): string[] =>
    facts.readmeSections.filter((s) => s.level > 0 && re.test(s.heading)).map((s) => `${facts.readmePath ?? 'README'}: "${s.heading}"`);
  const cap = (list: string[], max = 6): string[] => (list.length > max ? [...list.slice(0, max), `and ${list.length - max} more`] : list);

  switch (analyzerId) {
    case 'license':
      return ['LICENSE / COPYING files at the repository root', 'the license GitHub detected for the repository'];
    case 'readme':
      return readme;
    case 'setup':
      return cap([...readme, ...headings(/setup|install|getting started|run|usage|quick ?start/i), ...filesRead.filter((p) => /(^|\/)(package\.json|Makefile|docker-compose\.ya?ml)$/i.test(p))]);
    case 'aiDisclosure':
      return cap([...docsOrReadme, ...headings(/\bai\b|disclos|assist/i)]);
    case 'thirdParty':
      return cap([
        ...(manifests.length > 0 ? manifests.map((m) => `${m} (declared dependencies)`) : ['no supported manifest (package.json, requirements.txt, pyproject.toml, Pipfile) was read']),
        ...docsOrReadme,
      ]);
    case 'limitations':
      return cap([...readme, ...headings(/limit|known issue|caveat|not (yet )?work|todo|roadmap/i)]);
    case 'secrets':
      return [`${facts.coverage.filesScanned} of ${facts.coverage.textFilesInTree} text files (the files that were read)`, 'committed .env files in the file tree'];
    case 'demoLink':
      return [...readme, 'the repository homepage field'];
    case 'eventWindow':
      return cap([...docsOrReadme, ...headings(/built during|event|hackathon|timeline|pre-?existing/i), `${snapshot.commits.length} commit date${snapshot.commits.length === 1 ? '' : 's'}`]);
    case 'aiSignals':
      return [`${snapshot.commits.length} commit message${snapshot.commits.length === 1 ? '' : 's'} and authors`, 'AI tool config files in the file tree', ...readme];
    case 'entryPoint':
      return cap(['index.html, package.json "main"/scripts, and common entry files (main.*, app.*, index.*, manage.py)', ...readme]);
    case 'envVars':
      return cap(['source files that were read', ...filesRead.filter((p) => /(^|\/)\.env\.(example|sample|template)$/i.test(p)), ...readme]);
    case 'externalApi':
      return cap(['source files that were read (tests and fixtures skipped)', ...docsOrReadme]);
    case 'framework':
      return cap([...(manifests.length > 0 ? manifests : ['no supported manifest was read']), ...readme]);
    case 'publicRepo':
      return ['GitHub repository metadata (visibility)'];
  }
}
