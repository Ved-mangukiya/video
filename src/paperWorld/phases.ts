/** Names and timing of the paper moves, without any drawing code, so sound scripts can read them too. */
export const PAPER_TRANSITION_KINDS = ['page-curl', 'folder-open', 'stamp-through', 'split-reveal'] as const;
export type PaperTransitionKind = (typeof PAPER_TRANSITION_KINDS)[number];

/**
 * Parts of the move, as progress. The paper covers the whole picture from `covered` to `opens`,
 * so the cut between two scenes may fall anywhere between them (0.5 is safe for every kind).
 */
export const PAPER_PHASES = { covered: 0.24, opens: 0.54, clear: 0.985 } as const;
