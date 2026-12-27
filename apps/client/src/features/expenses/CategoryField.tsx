import { StyleSheet, Text, View } from 'react-native';

import { Choices } from '../../ui/Choices';
import { colors, fonts, spacing, textStyles } from '../../ui/tokens';
import { useCategoryChoices } from './useCategoryChoices';

type CategoryFieldProps = {
  /** The category the expense had when the form opened. */
  initial: string | null;
  value: string | null;
  onChange: (id: string | null) => void;
  /** Enter on web. */
  onSubmit: () => void;
};

/** The optional category. "Sin categoría" clears it. */
export function CategoryField({ initial, value, onChange, onSubmit }: CategoryFieldProps) {
  const { options, note } = useCategoryChoices(initial, value);

  return (
    <View style={styles.field}>
      {/* The group carries the label, so screen readers hear it once. */}
      <Text aria-hidden style={[textStyles.secondary, styles.label]}>
        Categoría
      </Text>
      <Choices
        label="Categoría"
        options={options.map(({ id, label }) => ({ value: id, label }))}
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
      />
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
