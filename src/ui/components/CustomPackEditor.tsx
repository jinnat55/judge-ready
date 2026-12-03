import { useRef } from 'react';
import formatDoc from '../../../docs/RULE_PACK_FORMAT.md?raw';
import { CUSTOM_PACK_LABEL } from '../../rules/customPack';

export interface CustomPackEditorProps {
  text: string;
  onText: (text: string) => void;
  /** null = not validated yet. */
  errors: string[] | null;
  /** Shown (polite) after a successful validation. */
  okMessage: string | null;
  onValidate: () => void;
  onFile: (file: File) => void;
  onDownloadTemplate: () => void;
}

/**
 * The "Use your own rule pack (JSON)" editor: textarea, file picker (FileReader in the parent), template download, format doc,
 * and an aria-live region with the error list. Pure presentation; validation lives in rules/validatePack.ts.
 */
export function CustomPackEditor({ text, onText, errors, okMessage, onValidate, onFile, onDownloadTemplate }: CustomPackEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const hasErrors = errors !== null && errors.length > 0;
  return (
    <div className="jr-custom" id="custom-pack-editor">
      <p className="jr-help">
        Your pack stays in this browser tab (memory only, nothing is uploaded or stored). Results will be labelled
        &quot;{CUSTOM_PACK_LABEL}&quot;.
      </p>
      <div className="jr-field">
        <label htmlFor="custom-pack-json">Rule pack JSON</label>
        <textarea
          id="custom-pack-json"
          className="jr-textarea"
          rows={8}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          value={text}
          onChange={(e) => onText(e.target.value)}
          aria-invalid={hasErrors ? true : undefined}
          aria-describedby="custom-pack-help custom-pack-status"
          placeholder='{ "id": "my-pack", "name": "My pack", ... }'
        />
        <p id="custom-pack-help" className="jr-help">Up to 200 KB and 60 rules. Start from the template if you are unsure.</p>
      </div>
      <div className="jr-actions jr-custom__actions">
        <input
          ref={fileRef}
          id="custom-pack-file"
          className="jr-sr-only"
          type="file"
          accept=".json,application/json"
          tabIndex={-1}
          aria-label="Choose a rule pack JSON file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
            e.target.value = '';
          }}
        />
        <button type="button" className="jr-btn" onClick={() => fileRef.current?.click()}>Choose JSON file</button>
        <button type="button" className="jr-btn" onClick={onValidate}>Validate pack</button>
        <button type="button" className="jr-btn" onClick={onDownloadTemplate}>Download template</button>
      </div>
      <div id="custom-pack-status" className="jr-custom__status" aria-live="polite" tabIndex={-1}>
        {hasErrors ? (
          <div className="jr-custom__errors">
            <p className="jr-field-error">
              {errors.length} problem{errors.length === 1 ? '' : 's'} found. Fix {errors.length === 1 ? 'it' : 'them'} to start a check.
            </p>
            <ul>{errors.slice(0, 40).map((e, i) => <li key={i}><code>{e}</code></li>)}</ul>
            {errors.length > 40 ? <p className="jr-help">and {errors.length - 40} more.</p> : null}
          </div>
        ) : okMessage ? (
          <p className="jr-help">{okMessage}</p>
        ) : null}
      </div>
      <details className="jr-custom__doc">
        <summary>Rule pack format (docs/RULE_PACK_FORMAT.md)</summary>
        <pre className="jr-custom__doctext" tabIndex={0}>{formatDoc}</pre>
      </details>
    </div>
  );
}
