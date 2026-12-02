import type { AiToolId } from '../types';

/**
 * AI tool vocabulary shared by aiSignals (commit/config evidence) and aiDisclosure (README mentions). FINAL data.
 * `mention` is tested against README/docs prose (word-boundary, case-insensitive).
 * `coAuthor` is tested against Co-Authored-By trailer values.
 * `botLogin` is tested against commit author logins.
 */
export interface AiToolPattern {
  id: AiToolId;
  label: string;
  mention: RegExp;
  coAuthor?: RegExp;
  botLogin?: RegExp;
}

export const AI_TOOLS: readonly AiToolPattern[] = [
  { id: 'claude', label: 'Claude (Anthropic)', mention: /\b(claude(\s+code)?|anthropic)\b/i, coAuthor: /\bclaude\b|anthropic\.com/i, botLogin: /^claude(\[bot\])?$/i },
  { id: 'copilot', label: 'GitHub Copilot', mention: /\b(github\s+)?copilot\b/i, coAuthor: /copilot/i, botLogin: /^copilot(-swe-agent)?(\[bot\])?$/i },
  { id: 'cursor', label: 'Cursor', mention: /\bcursor\s*(ai|ide|editor|agent)\b|\bcursor\.(com|sh)\b|\bbuilt (with|in) cursor\b/i, coAuthor: /cursor/i, botLogin: /^cursor(agent)?(\[bot\])?$/i },
  { id: 'codex', label: 'OpenAI Codex', mention: /\b(openai\s+)?codex\b/i, coAuthor: /codex/i, botLogin: /^(chatgpt-codex-connector|codex)(\[bot\])?$/i },
  { id: 'chatgpt', label: 'ChatGPT (OpenAI)', mention: /\b(chat\s?gpt|gpt-?[345](\.\d)?o?|openai)\b/i, coAuthor: /chatgpt|openai/i },
  { id: 'gemini', label: 'Gemini (Google)', mention: /\b(gemini|google\s+ai\s+studio|jules)\b/i, coAuthor: /gemini|jules/i, botLogin: /^(gemini-code-assist|google-labs-jules)(\[bot\])?$/i },
  { id: 'windsurf', label: 'Windsurf', mention: /\b(windsurf|codeium)\b/i, coAuthor: /windsurf|codeium/i },
  { id: 'devin', label: 'Devin', mention: /\bdevin(\.ai)?\b/i, coAuthor: /devin/i, botLogin: /^devin-ai-integration(\[bot\])?$/i },
  { id: 'aider', label: 'Aider', mention: /\baider\b/i, coAuthor: /aider/i },
  { id: 'replit-agent', label: 'Replit Agent', mention: /\breplit\s+(agent|ai)\b/i },
  { id: 'v0', label: 'v0 (Vercel)', mention: /\bv0(\.dev| by vercel)\b/i, botLogin: /^v0(\[bot\])?$/i },
  { id: 'bolt', label: 'Bolt.new', mention: /\bbolt\.new\b/i },
  { id: 'lovable', label: 'Lovable', mention: /\blovable(\.dev)?\b/i, botLogin: /^lovable-dev(\[bot\])?$/i },
];

/** Footers that indicate generated commits/PRs. Tested per line of commit messages. */
export const GENERATED_FOOTERS: ReadonlyArray<{ tool: AiToolId; pattern: RegExp }> = [
  { tool: 'claude', pattern: /generated with \[?claude code\]?/i },
  { tool: 'codex', pattern: /generated (with|by) (openai )?codex/i },
  { tool: 'copilot', pattern: /generated (with|by) (github )?copilot/i },
  { tool: 'cursor', pattern: /generated (with|by) cursor/i },
  { tool: 'gemini', pattern: /generated (with|by) gemini/i },
  { tool: 'other', pattern: /\b(ai|llm)[- ]generated\b/i },
];

/** Repo files that signal AI-assisted workflows. Path match is exact and case-insensitive. */
export const AI_CONFIG_FILES: ReadonlyArray<{ tool: AiToolId; path: string }> = [
  { tool: 'claude', path: 'CLAUDE.md' },
  { tool: 'claude', path: '.claude/settings.json' },
  { tool: 'other', path: 'AGENTS.md' },
  { tool: 'gemini', path: 'GEMINI.md' },
  { tool: 'cursor', path: '.cursorrules' },
  { tool: 'cursor', path: '.cursor/rules' },
  { tool: 'copilot', path: '.github/copilot-instructions.md' },
  { tool: 'windsurf', path: '.windsurfrules' },
  { tool: 'aider', path: '.aider.conf.yml' },
];

/** Phrases that count as an explicit "no AI was used" statement (satisfies AI disclosure). */
export const NO_AI_USED_PATTERNS: readonly RegExp[] = [
  /\bno (ai|generative ai|llm|ai tools?)( tools?)? (was|were) used\b/i,
  /\b(did not|didn't) use (any )?(ai|generative ai|llm)/i,
  /\bwithout (the use of )?(any )?(ai|generative ai) (tools?|assistance)\b/i,
];
