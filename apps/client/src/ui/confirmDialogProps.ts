export type ConfirmDialogProps = {
  title: string;
  message: string;
  confirmLabel: string;
  /** Closing the dialog in any other way calls `onCancel`. */
  onConfirm: () => void;
  onCancel: () => void;
};
