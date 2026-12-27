import type { UpdateExpenseRequest } from '@expenses/contracts';
import { type ReactNode, useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance } from 'react-native';

import { FormDialog } from '../../ui/FormDialog';
import { TextField } from '../../ui/TextField';
import { fonts, fontSizes } from '../../ui/tokens';
import { CategoryField } from './CategoryField';
import { DateField } from './DateField';
import { fromDateString, toDateString } from './dates';
import { amountText, parseAmount } from './money';

const MAX_DESCRIPTION_LENGTH = 200;

type Errors = { amount?: string; description?: string; date?: string };

/** The form always says which category, or null for none. */
export type ExpenseValues = UpdateExpenseRequest & { categoryId: string | null };

type ExpenseFormProps = {
  title: string;
  /** The expense being edited or corrected. Without it, the form starts empty and dated today. */
  initial?: ExpenseValues;
  busy: boolean;
  onClose: () => void;
  /** Receives the values once they are valid. */
  onSubmit: (values: ExpenseValues) => void;
  /** The notices and buttons under the fields. `submit` validates and calls `onSubmit`. */
  children: (submit: () => void) => ReactNode;
};

export function ExpenseForm({ title, initial, busy, onClose, onSubmit, children }: ExpenseFormProps) {
  const [amount, setAmount] = useState(() => (initial ? amountText(initial.amountCents) : ''));
  const [description, setDescription] = useState(initial?.description ?? '');
  const [date, setDate] = useState(() => initial?.spentOn ?? toDateString(new Date()));
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? null);
  const [errors, setErrors] = useState<Errors>({});
  const amountInput = useRef<TextInputInstance>(null);
  const descriptionInput = useRef<TextInputInstance>(null);

  function submit() {
    const parsed = parseAmount(amount);
    const text = description.trim();
    const found: Errors = {
      amount: 'error' in parsed ? parsed.error : undefined,
      description: !text
        ? 'Escribe una descripción.'
        : [...text].length > MAX_DESCRIPTION_LENGTH
          ? `Usa como máximo ${MAX_DESCRIPTION_LENGTH} caracteres.`
          : undefined,
      date: fromDateString(date) ? undefined : 'Elige una fecha válida.',
    };
    setErrors(found);
    if (!('cents' in parsed) || found.description || found.date) return;
    onSubmit({ amountCents: parsed.cents, description: text, spentOn: date, categoryId });
  }

  return (
    <FormDialog title={title} busy={busy} onClose={onClose} initialFocus={amountInput}>
      <TextField
        ref={amountInput}
        label="Monto (S/)"
        error={errors.amount}
        value={amount}
        onChangeText={(value) => {
          setAmount(value);
          setErrors((current) => ({ ...current, amount: undefined }));
        }}
        placeholder="0.00"
        keyboardType="decimal-pad"
        inputMode="decimal"
        autoComplete="off"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => descriptionInput.current?.focus()}
        inputStyle={styles.amount}
      />
      <TextField
        ref={descriptionInput}
        label="Descripción"
        error={errors.description}
        value={description}
        onChangeText={(value) => {
          setDescription(value);
          setErrors((current) => ({ ...current, description: undefined }));
        }}
        autoComplete="off"
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={submit}
      />
      <DateField
        label="Fecha"
        error={errors.date}
        value={date}
        onChange={(value) => {
          setDate(value);
          setErrors((current) => ({ ...current, date: undefined }));
        }}
        onSubmit={submit}
      />
      <CategoryField
        initial={initial?.categoryId ?? null}
        value={categoryId}
        onChange={setCategoryId}
        onSubmit={submit}
      />
      {children(submit)}
    </FormDialog>
  );
}

const styles = StyleSheet.create({
  amount: { fontFamily: fonts.heading, fontSize: fontSizes.title, minHeight: 64, fontVariant: ['tabular-nums'] },
});
