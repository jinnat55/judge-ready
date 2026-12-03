import { withInlineCode } from '../inlineCode';
import type { QaItem } from '../../core/qa/generateQa';
import { qaToMarkdown } from '../../core/qa/generateQa';
import { CopyButton } from './index';

/** "Judge Q&A prep": expandable open questions with evidence and a fill-in answer scaffold. Semantic <details>, keyboard friendly. */
export function QaPrepPanel({ items }: { items: readonly QaItem[] }) {
  return (
    <section className="jr-panel jr-qa" id="qa-prep" aria-labelledby="qa-h">
      <div className="jr-panel__head">
        <h2 id="qa-h">Judge Q&amp;A prep</h2>
        {items.length > 0 ? <CopyButton text={qaToMarkdown(items)} label="Copy all as Markdown" /> : null}
      </div>
      <p className="jr-panel__lede">
        Open questions a judge could ask, written from the facts in this repository. Each shows what you can point to and a
        three-bullet scaffold. The scaffold holds placeholders only: fill them with your own answers, nothing is invented.
      </p>
      {items.length === 0 ? (
        <p className="jr-empty">Not enough repository facts to prepare questions. Add a README with run steps, then check again.</p>
      ) : (
        <ol className="jr-qa__list">
          {items.map((q) => (
            <li key={q.id} className="jr-qa__item" data-category={q.category}>
              <details>
                <summary className="jr-qa__q">{withInlineCode(q.question)}</summary>
                <div className="jr-qa__body">
                  <p><strong>Why a judge asks:</strong> {withInlineCode(q.whyAsked)}</p>
                  <p className="jr-qa__label">You can point to:</p>
                  <ul>{q.evidence.map((e, i) => <li key={i}>{withInlineCode(e)}</li>)}</ul>
                  <p className="jr-qa__label">Answer scaffold:</p>
                  <ul>{q.scaffold.map((b, i) => <li key={i}>{withInlineCode(b)}</li>)}</ul>
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
