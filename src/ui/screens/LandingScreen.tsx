import { useRef, useState } from 'react';
import type { CheckInput, FixtureId } from '../../core/types';
import type { JudgeReadyError } from '../../core/errors';
import type { SafeCheckInput } from '../state';
import { isJudgeReadyError } from '../../core/errors';
import { parseRepoUrl } from '../../core/github/parseRepoUrl';
import { ErrorBanner, LimitationsNote } from '../components';

export interface LandingScreenProps {
  packOptions: ReadonlyArray<{ id: string; name: string; description: string }>;
  defaultPackId: string;
  /** Prefills fields after an error/cancel. */
  lastInput: SafeCheckInput | null;
  error: JudgeReadyError | null;
  selfRepoUrl: string;
  fixtures: Readonly<Record<FixtureId, { label: string; description: string }>>;
  onSubmit: (input: CheckInput) => void;
}

/**
 * Screen 1: URL field (label "Public GitHub repository"), rule-pack picker (radio cards), optional token field
 * (type=password, autocomplete=off, collapsed under "Advanced: GitHub token (optional)", helper text: "Kept in memory
 * for this tab only. Never stored or sent anywhere except api.github.com."), primary "Check repository",
 * secondary "Check this repo" (fills selfRepoUrl and submits), and "Use sample" (weak / strong).
 * Validation: parse on submit with parseRepoUrl; show inline error (aria-describedby) instead of submitting.
 * The token lives only in this component's state (gone when the screen unmounts) and is passed through onSubmit.
 */
export function LandingScreen(props: LandingScreenProps) {
  const [url, setUrl] = useState(props.lastInput?.kind === 'url' ? props.lastInput.url : '');
  const [packId, setPackId] = useState(props.lastInput?.packId ?? props.defaultPackId);
  const [token, setToken] = useState('');
  const [tokenOpen, setTokenOpen] = useState(props.error?.code === 'bad-token');
  const [urlError, setUrlError] = useState<string | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<HTMLInputElement>(null);

  const submitUrl = (value: string): void => {
    try {
      parseRepoUrl(value);
    } catch (e) {
      setUrlError(isJudgeReadyError(e) ? e.message : 'That does not look like a GitHub repository URL.');
      urlRef.current?.focus();
      return;
    }
    setUrlError(null);
    const trimmed = token.trim();
    props.onSubmit({ kind: 'url', url: value.trim(), packId, ...(trimmed ? { token: trimmed } : {}) });
  };

  const onErrorAction = (action: 'retry' | 'use-sample' | 'edit-url' | 'add-token'): void => {
    switch (action) {
      case 'use-sample':
        props.onSubmit({ kind: 'fixture', fixtureId: 'sample-weak', packId });
        break;
      case 'edit-url':
        urlRef.current?.focus();
        urlRef.current?.select();
        break;
      case 'add-token':
        setTokenOpen(true);
        setTimeout(() => tokenRef.current?.focus(), 0);
        break;
      case 'retry': {
        const last = props.lastInput;
        if (last?.kind === 'fixture') props.onSubmit(last);
        else if (last?.kind === 'url') props.onSubmit({ ...last, ...(token.trim() ? { token: token.trim() } : {}) });
        else submitUrl(url);
        break;
      }
    }
  };

  return (
    <main className="jr-screen jr-landing">
      <h1>See your repo through a judge's eyes</h1>
      <p className="jr-lede">
        Paste a public GitHub repository. Judge-Ready checks it against the hackathon rules, drafts your disclosures and
        quizzes you on your own project. It runs entirely in your browser.
      </p>
      {props.error && <ErrorBanner error={props.error} onAction={onErrorAction} />}
      <form
        className="jr-surface jr-docket"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submitUrl(url);
        }}
      >
        <div className="jr-field">
          <label htmlFor="repo-url">Public GitHub repository</label>
          <input
            id="repo-url"
            ref={urlRef}
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (urlError) setUrlError(null);
            }}
            placeholder="https://github.com/owner/repo"
            aria-invalid={urlError ? true : undefined}
            aria-describedby={urlError ? 'repo-url-error repo-url-help' : 'repo-url-help'}
          />
          <p id="repo-url-help" className="jr-muted">Public repositories only: judges cannot open private ones either.</p>
          {urlError ? <p id="repo-url-error" className="jr-field-error" role="alert">{urlError}</p> : null}
        </div>

        <fieldset className="jr-packs">
          <legend>Rule pack</legend>
          {props.packOptions.map((p) => (
            <label key={p.id} className="jr-pack">
              <input type="radio" name="pack" value={p.id} checked={packId === p.id} onChange={() => setPackId(p.id)} />{' '}
              <strong>{p.name}</strong>
              <span className="jr-muted"> {p.description}</span>
            </label>
          ))}
        </fieldset>

        <details className="jr-token" open={tokenOpen} onToggle={(e) => setTokenOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>Advanced: GitHub token (optional)</summary>
          <div className="jr-field">
            <label htmlFor="gh-token">GitHub token</label>
            <input
              id="gh-token"
              ref={tokenRef}
              type="password"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              aria-describedby="gh-token-help"
            />
            <p id="gh-token-help" className="jr-muted">
              Kept in memory for this tab only. Never stored or sent anywhere except api.github.com. It only raises the
              rate limit; no permissions are needed.
            </p>
          </div>
        </details>

        <div className="jr-actions">
          <button type="submit" className="jr-btn jr-btn--primary">Check repository</button>
          <button
            type="button"
            className="jr-btn"
            onClick={() => {
              setUrl(props.selfRepoUrl);
              submitUrl(props.selfRepoUrl);
            }}
          >
            Check this repo
          </button>
        </div>
        <div className="jr-samples" role="group" aria-label="Offline samples">
          <p className="jr-muted">No network needed:</p>
          {(Object.keys(props.fixtures) as FixtureId[]).map((id) => (
            <button key={id} type="button" className="jr-btn" onClick={() => props.onSubmit({ kind: 'fixture', fixtureId: id, packId })}>
              Try a sample: {props.fixtures[id].label}
            </button>
          ))}
        </div>
      </form>
      <LimitationsNote />
    </main>
  );
}
