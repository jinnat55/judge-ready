import type { ReactNode } from 'react';

/** Renders `backtick` spans in generated text as <code> instead of showing raw backticks. */
export function withInlineCode(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) => (/^`[^`]+`$/.test(part) ? <code key={i}>{part.slice(1, -1)}</code> : part));
}
