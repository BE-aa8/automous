/** A single spelling restriction. Challenges are lists of these. */
export type Constraint =
  | { type: 'bank'; letters: string[] }
  | { type: 'minLength'; n: number }
  | { type: 'exactLength'; n: number }
  | { type: 'startsWith'; s: string }
  | { type: 'endsWith'; s: string }
  | { type: 'contains'; letters: string[] }
  | { type: 'containsSeq'; s: string }
  | { type: 'forbid'; letters: string[] }
  | { type: 'vowelCount'; n: number }
  | { type: 'noRepeat' }
  | { type: 'doubleLetter' }
  | { type: 'pattern'; pattern: string }; // '_' = any letter, e.g. "_r_a_"

export type ConstraintType = Constraint['type'];

/** How the challenge is presented to the player. */
export type ChallengeKind = 'letterBank' | 'rules' | 'pattern';

export interface Challenge {
  id: string;
  kind: ChallengeKind;
  title: string;
  constraints: Constraint[];
  /** Letter tiles, present for letterBank challenges. */
  tiles?: Tile[];
  timeLimitMs: number;
  /** Number of known "fair" solutions (common words). Used for tuning/hints. */
  solutionCount: number;
  /** A handful of example solutions, most familiar first. */
  sampleSolutions: string[];
  /** 0..1 rough difficulty estimate derived from dictionary data. */
  difficulty: number;
  floor: number;
  isBoss?: boolean;
}

export interface Tile {
  id: number;
  letter: string;
}
