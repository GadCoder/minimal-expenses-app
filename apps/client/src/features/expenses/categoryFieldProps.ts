export type CategoryFieldProps = {
  /** The category the expense had when the form opened. */
  initial: string | null;
  value: string | null;
  onChange: (id: string | null) => void;
  /** Enter on web. */
  onSubmit: () => void;
};
