import { useEffect } from 'react';
import type { CheckReport } from '../../core/types';
import { generateQa } from '../../core/qa/generateQa';
import { buildMarkdownReport, buildSummaryLine, reportFileName } from '../../core/report/markdown';
import { CopyButton, Icon } from './index';
import { downloadTextFile } from '../download';

const today = (): string => new Date().toISOString().slice(0, 10);

/** While printing, open every <details> (findings, Q&A) so the printout is complete; restore afterwards. */
export function usePrintExpandsDetails(): void {
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const before = (): void => {
      opened = [...document.querySelectorAll<HTMLDetailsElement>('main details:not([open])')];
      for (const d of opened) d.open = true;
    };
    const after = (): void => {
      for (const d of opened) d.open = false;
      opened = [];
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
}

/** Export toolbar on the Results screen: Markdown download, one-line summary, print / save as PDF. Nothing leaves the browser. */
export function ReportToolbar({ report }: { report: CheckReport }) {
  usePrintExpandsDetails();
  const date = today();
  const markdown = (): string => buildMarkdownReport(report, { qa: generateQa(report.facts, report.snapshot, report.pack), generatedOn: date });
  return (
    <section className="jr-toolbar" aria-label="Export this report" id="export">
      <button type="button" className="jr-btn" onClick={() => downloadTextFile(reportFileName(report), markdown(), 'text/markdown')}>
        <Icon name="file" />Download report (Markdown)
      </button>
      <CopyButton text={buildSummaryLine(report, date)} label="Copy summary line" copiedLabel="Summary copied" />
      <button type="button" className="jr-btn" onClick={() => window.print()}>Print / save as PDF</button>
    </section>
  );
}
