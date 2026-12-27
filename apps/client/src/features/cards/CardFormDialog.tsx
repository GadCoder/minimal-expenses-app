import type { Card } from '@expenses/contracts';
import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';
import { StyleSheet, Text, type TextInputInstance, View } from 'react-native';

import { ApiError } from '../../api/client';
import { Button } from '../../ui/Button';
import { CardBrandIcon } from '../../ui/CardBrandIcon';
import { Choices } from '../../ui/Choices';
import { FormDialog } from '../../ui/FormDialog';
import { Notice } from '../../ui/Notice';
import { TextField } from '../../ui/TextField';
import { colors, fonts, spacing, textStyles } from '../../ui/tokens';
import { type CardErrors, type CardValues, cardValues, describeCardSaveFailure, isSameCard, onlyDigits, readCard } from './cardForm';
import { useCards } from './CardsProvider';
import { BRAND_NAMES, BRANDS } from './options';

const BRAND_OPTIONS = BRANDS.map((brand) => ({
  value: brand,
  label: BRAND_NAMES[brand],
  icon: <CardBrandIcon brand={brand} />,
}));

/** Creates a card, or changes the given one. `ended` means that saving again cannot help. */
export function CardFormDialog({ card, onClose }: { card?: Card; onClose: () => void }) {
  const { create, update } = useCards();
  // Every retry of a form sends the same ID, so it cannot create two cards.
  const [id] = useState(() => card?.id ?? randomUUID());
  const [values, setValues] = useState(() => cardValues(card));
  const [errors, setErrors] = useState<CardErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const attempted = useRef(false);
  const nameInput = useRef<TextInputInstance>(null);
  const digitsInput = useRef<TextInputInstance>(null);
  const closingInput = useRef<TextInputInstance>(null);
  const paymentInput = useRef<TextInputInstance>(null);

  function change<K extends keyof CardValues>(field: K, value: CardValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function save() {
    if (submitting.current || ended) return;
    const read = readCard(values);
    setErrors('errors' in read ? read.errors : {});
    setFailure(null);
    if (!('fields' in read)) return;
    // After a failed request the server may hold other data, so then the values are always sent.
    if (card && !attempted.current && isSameCard(card, read.fields)) return onClose();
    submitting.current = true;
    attempted.current = true;
    setBusy(true);
    try {
      const saved = card ? await update(id, read.fields) : await create({ id, ...read.fields });
      if (!saved.deleted) return onClose();
      // An earlier attempt created it, and it was deleted since.
      setFailure(describeCardSaveFailure(404));
      setEnded(true);
    } catch (error) {
      const status = error instanceof ApiError ? error.status : null;
      setFailure(describeCardSaveFailure(status));
      setEnded(status === 404 || status === 409);
    }
    setBusy(false);
    submitting.current = false;
  }

  return (
    <FormDialog title={card ? 'Editar tarjeta' : 'Agregar tarjeta'} busy={busy} onClose={onClose} initialFocus={nameInput}>
      <TextField
        ref={nameInput}
        label="Nombre"
        hint="Por ejemplo, el nombre del banco."
        error={errors.name}
        value={values.name}
        onChangeText={(value) => change('name', value)}
        autoComplete="off"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => digitsInput.current?.focus()}
      />
      <View style={styles.field}>
        {/* The group carries the label, so screen readers hear it once. */}
        <Text aria-hidden style={[textStyles.secondary, styles.label]}>
          Marca
        </Text>
        <Choices
          label={errors.brand ? `Marca. ${errors.brand}` : 'Marca'}
          options={BRAND_OPTIONS}
          value={values.brand}
          onChange={(value) => change('brand', value)}
          onSubmit={() => void save()}
        />
        {errors.brand ? (
          <Text role="alert" style={[textStyles.secondary, styles.error]}>
            {errors.brand}
          </Text>
        ) : null}
      </View>
      <TextField
        ref={digitsInput}
        label="Últimos 4 dígitos (opcional)"
        hint="Sirven para distinguir tus tarjetas. No escribas el número completo."
        error={errors.lastFour}
        value={values.lastFour}
        onChangeText={(value) => change('lastFour', onlyDigits(value, 4))}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="off"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => closingInput.current?.focus()}
      />
      <TextField
        ref={closingInput}
        label="Día de cierre"
        hint="Cuando cierra el estado de cuenta. Una compra de ese día entra en él."
        error={errors.closingDay}
        value={values.closingDay}
        onChangeText={(value) => change('closingDay', onlyDigits(value, 2))}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="off"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => paymentInput.current?.focus()}
      />
      <TextField
        ref={paymentInput}
        label="Día de pago"
        hint="Se paga el primero después del cierre. En meses más cortos, el último día."
        error={errors.paymentDay}
        value={values.paymentDay}
        onChangeText={(value) => change('paymentDay', onlyDigits(value, 2))}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="off"
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={() => void save()}
      />
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      {ended ? (
        <Button label="Volver a la lista" onPress={onClose} />
      ) : (
        <Button label="Guardar" busy={busy} onPress={() => void save()} />
      )}
    </FormDialog>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontFamily: fonts.semibold, color: colors.text },
  error: { color: colors.error },
});
