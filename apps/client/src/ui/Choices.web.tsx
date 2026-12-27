import { useId } from 'react';

import type { ChoicesProps } from './choicesProps';
import { colors, controlHeight, fonts, fontSizes, radius, spacing } from './tokens';

// Native radio buttons, drawn as choices: the browser gives them arrow keys and their states.
const CSS = `
.choices { display: flex; flex-wrap: wrap; gap: ${spacing.sm}px; }
.choice { position: relative; display: flex; max-width: 100%; }
.choice input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.choice span {
  box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: ${spacing.sm}px;
  min-height: ${controlHeight}px; min-width: 0;
  padding: ${spacing.xs}px ${spacing.md}px; border: 1px solid ${colors.border}; border-radius: ${radius}px;
  overflow-wrap: anywhere; color: ${colors.text}; font-family: ${fonts.regular}; font-size: ${fontSizes.body}px;
}
.choice svg { flex-shrink: 0; }
.choice input:checked + span {
  border-color: ${colors.accent}; box-shadow: 0 0 0 1px ${colors.accent}; background: ${colors.accentSoft};
  color: ${colors.accent}; font-family: ${fonts.semibold};
}
.choice input:focus-visible + span { outline: 2px solid ${colors.accent}; outline-offset: 3px; }
.choices.segmented {
  flex-wrap: nowrap; gap: 0; padding: ${spacing.xs}px; margin-right: ${spacing.xs}px;
  background: ${colors.surfaceMuted}; border-radius: ${radius}px;
}
.segmented .choice span { min-width: ${controlHeight}px; padding: 0 ${spacing.xs}px; border-color: transparent; }
.segmented .choice input:checked + span { border-color: ${colors.accent}; background: ${colors.background}; }
.segmented .choice input:focus-visible + span { outline-offset: 2px; }
`;

/** One choice among a few, to pick. */
export function Choices<T extends string | null>({
  label,
  options,
  value,
  onChange,
  onSubmit,
  segmented,
}: ChoicesProps<T>) {
  const name = useId();

  return (
    <>
      <style>{CSS}</style>
      <div role="radiogroup" aria-label={label} className={segmented ? 'choices segmented' : 'choices'}>
        {options.map((option) => (
          <label key={option.value ?? ''} className="choice">
            <input
              type="radio"
              name={name}
              aria-label={option.spokenLabel}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                onSubmit();
              }}
            />
            <span>
              {option.icon}
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </>
  );
}
