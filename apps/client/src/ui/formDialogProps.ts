import type { ReactNode, RefObject } from 'react';

export type FormDialogProps = {
  title: string;
  /** While true, the form cannot be closed. */
  busy: boolean;
  onClose: () => void;
  initialFocus: RefObject<{ focus: () => void } | null>;
  children: ReactNode;
};
