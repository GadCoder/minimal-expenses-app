import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CardBrandIcon } from '../../ui/CardBrandIcon';
import { Choices } from '../../ui/Choices';
import { colors, fonts, spacing, textStyles } from '../../ui/tokens';
import { useCards } from '../cards/CardsProvider';
import { DIRECT_PAYMENT, paymentOptions } from '../cards/options';

type PaymentFieldProps = {
  /** The card the expense had when the form opened. */
  initial: string | null;
  value: string | null;
  onChange: (id: string | null) => void;
  /** Enter on web. */
  onSubmit: () => void;
};

/** How the expense was paid. Without cards there is nothing to choose, so it takes no space. */
export function PaymentField({ initial, value, onChange, onSubmit }: PaymentFieldProps) {
  const { cards, failed, reload } = useCards();

  useEffect(() => {
    void reload();
  }, [reload]);

  const options = paymentOptions(cards, initial, value);
  const note =
    cards === null && failed
      ? `No se pudieron cargar las tarjetas. ${
          value === null ? `El gasto se guardará como ${DIRECT_PAYMENT}.` : 'Si no cambias nada, conserva su tarjeta.'
        }`
      : null;
  if (options.length < 2 && !note) return null;

  return (
    <View style={styles.field}>
      {options.length > 1 ? (
        <>
          {/* The group carries the label, so screen readers hear it once. */}
          <Text aria-hidden style={[textStyles.secondary, styles.label]}>
            Forma de pago
          </Text>
          <Choices
            label="Forma de pago"
            options={options.map(({ id, label, spokenLabel, brand }) => ({
              value: id,
              label,
              spokenLabel,
              icon: brand === undefined ? undefined : <CardBrandIcon brand={brand} />,
            }))}
            value={value}
            onChange={onChange}
            onSubmit={onSubmit}
          />
        </>
      ) : null}
      {note ? (
        <Text role="status" style={textStyles.secondary}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontFamily: fonts.semibold, color: colors.text },
});
