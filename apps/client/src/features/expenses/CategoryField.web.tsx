import { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, controlHeight, fonts, fontSizes, radius, spacing, textStyles } from '../../ui/tokens';
import type { CategoryFieldProps } from './categoryFieldProps';
import { useCategoryChoices } from './useCategoryChoices';

// Native radio buttons, drawn as choices: the browser gives them arrow keys and their states.
const CSS = `
.category-options { display: flex; flex-wrap: wrap; gap: ${spacing.sm}px; }
.category-option { position: relative; display: flex; max-width: 100%; }
.category-option input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.category-option span {
  box-sizing: border-box; display: flex; align-items: center; min-height: ${controlHeight}px; min-width: 0;
  padding: ${spacing.xs}px ${spacing.md}px; border: 1px solid ${colors.border}; border-radius: ${radius}px;
  overflow-wrap: anywhere; color: ${colors.text}; font-family: ${fonts.regular}; font-size: ${fontSizes.body}px;
}
.category-option input:checked + span {
  border-color: ${colors.accent}; box-shadow: 0 0 0 1px ${colors.accent}; background: ${colors.accentSoft};
  color: ${colors.accent}; font-family: ${fonts.semibold};
}
.category-option input:focus-visible + span { outline: 2px solid ${colors.accent}; outline-offset: 3px; }
`;

/** The optional category, as choices to pick. "Sin categoría" clears it. */
export function CategoryField({ initial, value, onChange, onSubmit }: CategoryFieldProps) {
  const { options, note } = useCategoryChoices(initial, value);
  const name = useId();
  const labelId = useId();

  return (
    <View style={styles.field}>
      <Text nativeID={labelId} style={[textStyles.secondary, styles.label]}>
        Categoría
      </Text>
      <style>{CSS}</style>
      <div role="radiogroup" aria-labelledby={labelId} className="category-options">
        {options.map(({ id, label }) => (
          <label key={id ?? ''} className="category-option">
            <input
              type="radio"
              name={name}
              checked={id === value}
              onChange={() => onChange(id)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                onSubmit();
              }}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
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
