import { useRef, useState } from 'react';
import type { CheckInput, FixtureId } from '../../core/types';
import type { JudgeReadyError } from '../../core/errors';
import type { SafeCheckInput } from '../state';
import { isJudgeReadyError } from '../../core/errors';
import { parseRepoUrl } from '../../core/github/parseRepoUrl';
import { BrandMark, ErrorBanner, Icon, ThemeToggle, useTilt } from '../components';
import { LaunchScene } from '../components/LaunchScene';
import { CustomPackEditor } from '../components/CustomPackEditor';
import { downloadTextFile } from '../download';
import { CUSTOM_PACK_ID, getCustomPackText, setCustomPack, setCustomPackText } from '../../rules/customPack';
import { MAX_PACK_BYTES, validatePackText } from '../../rules/validatePack';
import genericDevpost from '../../rules/packs/generic-devpost.json';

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

/** The four questions shown on the landing page, as unlit lamps (they light up on the Results screen). */
const JUDGE_QUESTIONS = [
  'Can I find a demo in under 2 minutes?',
  'Can I run it from the README?',
  'Do I understand the problem it solves?',
  'Are the required disclosures there?',
];

const SAMPLE_COPY: Readonly<Record<FixtureId, { title: string; body: string; status: 'fail' | 'pass' }>> = {
  'sample-weak': { title: 'quick-notes', body: 'A Flask app with missing disclosures, a hard-coded key and a committed .env file.', status: 'fail' },
  'sample-strong': { title: 'trail-buddy', body: 'A React + Vite app with a complete README, disclosures, license and demo link.', status: 'pass' },
};

/**
 * Screen 1: URL field (label "Public GitHub repository"), rule-pack picker (radio cards), optional token field
 * (type=password, collapsed under "Advanced: GitHub token (optional)"), primary "Check repository", secondary
 * "Check this repo", and "Try sample reports" (offline, bundled fixtures).
 * Validation: parse on submit with parseRepoUrl; show inline error (aria-describedby) instead of submitting.
 * The token lives only in this component's state (gone when the screen unmounts) and is passed through onSubmit.
 */
export function LandingScreen(props: LandingScreenProps) {
  const [url, setUrl] = useState(props.lastInput?.kind === 'url' ? props.lastInput.url : '');
  const [packId, setPackId] = useState(props.lastInput?.packId ?? props.defaultPackId);
  const [token, setToken] = useState('');
  const [tokenOpen, setTokenOpen] = useState(props.error?.code === 'bad-token');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [customText, setCustomText] = useState(getCustomPackText());
  const [customErrors, setCustomErrors] = useState<string[] | null>(null);
  const [customOk, setCustomOk] = useState<string | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<HTMLInputElement>(null);
  const docket = useRef<HTMLFormElement>(null);
  useTilt(docket, 3);

  /** Validate the custom pack (if chosen) and put it in memory. Returns false and shows the errors when invalid. */
  const prepareCustomPack = (text = customText): boolean => {
    const result = validatePackText(text);
    if (!result.ok) {
      setCustomErrors(result.errors);
      setCustomOk(null);
      setTimeout(() => document.getElementById('custom-pack-status')?.focus(), 0);
      return false;
    }
    setCustomPack(result.pack);
    setCustomPackText(text);
    setCustomErrors(null);
    setCustomOk(`Pack "${result.pack.name}" is valid: ${result.pack.rules.length} rule${result.pack.rules.length === 1 ? '' : 's'}. It is not verified by Judge-Ready.`);
    return true;
  };
  const readCustomFile = (file: File): void => {
    if (file.size > MAX_PACK_BYTES) {
      setCustomErrors([`$: the file is larger than ${MAX_PACK_BYTES / 1024} KB.`]);
      setCustomOk(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCustomText(text);
      prepareCustomPack(text);
    };
    reader.onerror = () => setCustomErrors(['$: the file could not be read.']);
    reader.readAsText(file);
  };
  const isCustom = packId === CUSTOM_PACK_ID;

  const submitUrl = (value: string): void => {
    try {
      parseRepoUrl(value);
    } catch (e) {
      setUrlError(isJudgeReadyError(e) ? e.message : 'That does not look like a GitHub repository URL.');
      urlRef.current?.focus();
      return;
    }
    setUrlError(null);
    if (isCustom && !prepareCustomPack()) return;
    const trimmed = token.trim();
    props.onSubmit({ kind: 'url', url: value.trim(), packId, ...(trimmed ? { token: trimmed } : {}) });
  };

  const openSample = (id: FixtureId): void => {
    if (isCustom && !prepareCustomPack()) return;
    props.onSubmit({ kind: 'fixture', fixtureId: id, packId });
  };

  const onErrorAction = (action: 'retry' | 'use-sample' | 'edit-url' | 'add-token'): void => {
    switch (action) {
      case 'use-sample':
        openSample('sample-weak');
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
    <main className="jr-landing">
      <div className="jr-stage">
        <LaunchScene variant="hero" />
        <header className="jr-topbar">
          <BrandMark />
          <p className="jr-topbar__note"><Icon name="lock" />Runs in your browser. No sign-in, no server.</p>
          <ThemeToggle />
        </header>

        <div className="jr-hero__copy">
          <h1 className="jr-hero__title">See your repo through a judge's eyes</h1>
          <p className="jr-hero__lede">
            Paste a public GitHub repository. Judge-Ready checks it against the hackathon's repository rules, drafts your disclosures,
            and quizzes you on your own project before a judge does.
          </p>
        </div>
        <div className="jr-hero__runway" aria-hidden="true" />

        <form
          ref={docket}
          className="jr-plate jr-docket"
          noValidate
          aria-labelledby="docket-h"
          onSubmit={(e) => {
            e.preventDefault();
            submitUrl(url);
          }}
        >
          <div className="jr-plate__inner">
            <h2 id="docket-h" className="jr-docket__title">Check a repository</h2>
            {props.error && <ErrorBanner error={props.error} onAction={onErrorAction} />}
            <div className="jr-field">
              <label htmlFor="repo-url">Public GitHub repository</label>
              <div className="jr-input-well">
                <Icon name="search" className="jr-input-well__icon" />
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
              </div>
              <p id="repo-url-help" className="jr-help">Public repositories only: judges cannot open private ones either.</p>
              {urlError ? <p id="repo-url-error" className="jr-field-error" role="alert">{urlError}</p> : null}
            </div>

            <fieldset className="jr-packs">
              <legend>Rule pack</legend>
              {props.packOptions.map((p) => (
                <label key={p.id} className="jr-pack">
                  <input type="radio" name="pack" value={p.id} checked={packId === p.id} onChange={() => setPackId(p.id)} />
                  <span className="jr-pack__radio" aria-hidden="true" />
                  <span className="jr-pack__text">
                    <span className="jr-pack__name">{p.name}</span>
                    <span className="jr-pack__desc">{p.description}</span>
                  </span>
                </label>
              ))}
              <label className="jr-pack">
                <input type="radio" name="pack" value={CUSTOM_PACK_ID} checked={isCustom} onChange={() => setPackId(CUSTOM_PACK_ID)} aria-describedby="custom-pack-option-desc" />
                <span className="jr-pack__radio" aria-hidden="true" />
                <span className="jr-pack__text">
                  <span className="jr-pack__name">Use your own rule pack (JSON)</span>
                  <span id="custom-pack-option-desc" className="jr-pack__desc">Paste or upload a pack for a hackathon that is not listed. It is checked here, never uploaded.</span>
                </span>
              </label>
              {isCustom ? (
                <CustomPackEditor
                  text={customText}
                  onText={(t) => { setCustomText(t); setCustomErrors(null); setCustomOk(null); }}
                  errors={customErrors}
                  okMessage={customOk}
                  onValidate={() => { prepareCustomPack(); }}
                  onFile={readCustomFile}
                  onDownloadTemplate={() => downloadTextFile('judge-ready-rule-pack-template.json', `${JSON.stringify(genericDevpost, null, 2)}\n`, 'application/json')}
                />
              ) : null}
            </fieldset>

            <details className="jr-token" open={tokenOpen} onToggle={(e) => setTokenOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary>Advanced: GitHub token (optional)</summary>
              <div className="jr-field">
                <label htmlFor="gh-token">GitHub token</label>
                <div className="jr-input-well">
                  <Icon name="lock" className="jr-input-well__icon" />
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
                </div>
                <p id="gh-token-help" className="jr-help">
                  Kept in memory for this tab only. Never stored or sent anywhere except api.github.com. It only raises the
                  rate limit; no permissions are needed.
                </p>
              </div>
            </details>

            <div className="jr-actions">
              <button type="submit" className="jr-btn jr-btn--primary jr-btn--lg">Check repository</button>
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
          </div>
        </form>
      </div>

      <div className="jr-screen jr-landing__more">
      <section className="jr-asks" aria-labelledby="asks-h">
        <div className="jr-asks__head">
          <h2 id="asks-h">What a judge checks first</h2>
          <p className="jr-help">Four lamps, unlit until you run a check. The same lamps sit on the launch tower above.</p>
        </div>
        <ul className="jr-asks__list">
          {JUDGE_QUESTIONS.map((q) => (
            <li key={q}><span className="jr-lamp jr-lamp--off" aria-hidden="true" />{q}</li>
          ))}
        </ul>
      </section>

      <section className="jr-samples" aria-labelledby="samples-h">
        <div className="jr-samples__head">
          <h2 id="samples-h">Try sample reports</h2>
          <p className="jr-help">Two bundled, fictional repositories. They open instantly and work with no network connection.</p>
        </div>
        <ul className="jr-sample-list">
          {(Object.keys(props.fixtures) as FixtureId[]).map((id) => {
            const c = SAMPLE_COPY[id];
            return (
              <li key={id} className="jr-sample" data-status={c.status}>
                <span className="jr-sample__file" aria-hidden="true"><Icon name="file" /></span>
                <div className="jr-sample__text">
                  <p className="jr-sample__name">{props.fixtures[id].label}</p>
                  <p className="jr-sample__body">{c.body}</p>
                </div>
                <button type="button" className="jr-btn" onClick={() => openSample(id)}>
                  Open sample report<span className="jr-sr-only">: {c.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      </div>
    </main>
  );
}
