import type { Status } from './types';

/**
 * Room-to-grow and problem stops aren't named in words: the scoreboard shows their shape and
 * figure without grading the line.
 */
export const STATUS_LABELS: Partial<Record<Status, string>> = {
  win: 'Win',
  good: 'Good',
  insufficient: 'Not enough data',
  na: 'Not measured',
  unscored: 'Not scored',
};
