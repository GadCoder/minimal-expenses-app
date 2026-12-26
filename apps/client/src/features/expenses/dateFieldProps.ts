export type DateFieldProps = {
  label: string;
  /** YYYY-MM-DD. The web input reports an empty string while the date is incomplete. */
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
};
