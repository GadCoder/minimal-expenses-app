import type { ReactNode } from 'react';

export type Choice<T> = {
  value: T;
  label: string;
  /** For screen readers, when the label alone is not clear. */
  spokenLabel?: string;
  /** Shown before the label. Decorative. */
  icon?: ReactNode;
};

export type ChoicesProps<T> = {
  /** What a screen reader calls the group. */
  label: string;
  options: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Enter on web. */
  onSubmit: () => void;
  /** A compact control for a few short choices, instead of separate wrapping ones. */
  segmented?: boolean;
};
