import type { Currency, UpdateExpenseRequest } from '@expenses/contracts';
import { type ReactNode, useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance } from 'react-native';

import { FormDialog } from '../../ui/FormDialog';
import { TextField } from '../../ui/TextField';
import { fonts, fontSizes, spacing } from '../../ui/tokens';
import { CategoryField } from './CategoryField';
import { CurrencyChoice } from './CurrencyChoice';
import { DateField } from './DateField';
import { fromDateString, toDateString } from './dates';
import { amountText, CURRENCY_SYMBOLS, parseAmount } from './money';
import { PaymentField } from './PaymentField';

const MAX_DESCRIPTION_LENGTH = 200;

type Errors = { amount?: string; description?: string; date?: string };

/** The form always says the currency, and which category and card, or null for none. */
export type ExpenseValues = UpdateExpenseRequest & {
  currency: Currency;
  categoryId: string | null;
  cardId: string | null;
};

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
  // New expenses always start in soles.
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? 'PEN');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [date, setDate] = useState(() => initial?.spentOn ?? toDateString(new Date()));
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? null);
  const [cardId, setCardId] = useState(initial?.cardId ?? null);
  const [errors, setErrors] = useState<Errors>({});
  const amountInput = useRef<TextInputInstance>(null);
  const descriptionInput = useRef<TextInputInstance>(null);

  function submit() {
    const parsed = parseAmount(amount, currency);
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
    onSubmit({ amountCents: parsed.cents, currency, description: text, spentOn: date, categoryId, cardId });
  }

  function changeCurrency(next: Currency) {
    setCurrency(next);
    // An amount error may name the currency.
    const parsed = parseAmount(amount, next);
    setErrors((current) => ({ ...current, amount: current.amount && 'error' in parsed ? parsed.error : undefined }));
  }

  return (
    <FormDialog title={title} busy={busy} onClose={onClose} initialFocus={amountInput}>
      <TextField
        ref={amountInput}
        label={`Monto (${CURRENCY_SYMBOLS[currency]})`}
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
        trailing={<CurrencyChoice value={currency} onChange={changeCurrency} onSubmit={submit} />}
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
      <PaymentField initial={initial?.cardId ?? null} value={cardId} onChange={setCardId} onSubmit={submit} />
      {children(submit)}
    </FormDialog>
  );
}

const styles = StyleSheet.create({
  amount: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    minHeight: 64,
    fontVariant: ['tabular-nums'],
    // Leaves room for long amounts next to the currency, down to narrow phones.
    paddingLeft: spacing.sm,
    paddingRight: 0,
  },
});
