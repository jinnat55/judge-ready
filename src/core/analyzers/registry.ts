import type { AnalyzerFn, AnalyzerId } from '../types';
import { checkLicense } from './license';
import { checkReadme } from './readme';
import { checkSetup } from './setup';
import { checkAiDisclosure } from './aiDisclosure';
import { checkThirdParty } from './thirdParty';
import { checkLimitations } from './limitations';
import { checkSecrets } from './secrets';
import { checkDemoLink } from './demoLink';
import { checkEventWindow } from './eventWindow';
import { checkAiSignals } from './aiSignals';
import { checkEntryPoint } from './entryPoint';
import { checkEnvVars } from './envVars';
import { checkExternalApi } from './externalApi';
import { checkFramework } from './framework';
import { checkPublicRepo } from './publicRepo';

/** analyzerId -> rule check. FINAL. Rule packs reference these ids; adding a pack needs no code. */
export const ANALYZERS: Readonly<Record<AnalyzerId, AnalyzerFn>> = {
  license: checkLicense,
  readme: checkReadme,
  setup: checkSetup,
  aiDisclosure: checkAiDisclosure,
  thirdParty: checkThirdParty,
  limitations: checkLimitations,
  secrets: checkSecrets,
  demoLink: checkDemoLink,
  eventWindow: checkEventWindow,
  aiSignals: checkAiSignals,
  entryPoint: checkEntryPoint,
  envVars: checkEnvVars,
  externalApi: checkExternalApi,
  framework: checkFramework,
  publicRepo: checkPublicRepo,
};

export function isAnalyzerId(id: string): id is AnalyzerId {
  return Object.prototype.hasOwnProperty.call(ANALYZERS, id);
}
