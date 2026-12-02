import { useState } from 'react';
import type { CheckInput, FixtureId } from '../../core/types';
import type { JudgeReadyError } from '../../core/errors';
import type { SafeCheckInput } from '../state';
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
 * TODO(sonnet): wire validation, token field, ErrorBanner actions (use-sample -> submit sample-weak).
 */
export function LandingScreen(props: LandingScreenProps) {
  const [url, setUrl] = useState(props.lastInput?.kind === 'url' ? props.lastInput.url : '');
  const [packId, setPackId] = useState(props.lastInput?.packId ?? props.defaultPackId);
  return (
    <main className="jr-screen jr-landing">
      <h1>See your repo through a judge's eyes</h1>
      {props.error && <ErrorBanner error={props.error} onAction={() => props.onSubmit({ kind: 'fixture', fixtureId: 'sample-weak', packId })} />}
      <form onSubmit={(e) => { e.preventDefault(); props.onSubmit({ kind: 'url', url, packId }); }}>
        <label htmlFor="repo-url">Public GitHub repository</label>
        <input id="repo-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/owner/repo" />
        <fieldset>
          <legend>Rule pack</legend>
          {props.packOptions.map((p) => (
            <label key={p.id}><input type="radio" name="pack" value={p.id} checked={packId === p.id} onChange={() => setPackId(p.id)} /> {p.name}</label>
          ))}
        </fieldset>
        <button type="submit" className="jr-btn jr-btn--primary">Check repository</button>
        <button type="button" className="jr-btn" onClick={() => props.onSubmit({ kind: 'url', url: props.selfRepoUrl, packId })}>Check this repo</button>
        {(Object.keys(props.fixtures) as FixtureId[]).map((id) => (
          <button key={id} type="button" className="jr-btn" onClick={() => props.onSubmit({ kind: 'fixture', fixtureId: id, packId })}>{props.fixtures[id].label}</button>
        ))}
      </form>
      <LimitationsNote />
    </main>
  );
}
