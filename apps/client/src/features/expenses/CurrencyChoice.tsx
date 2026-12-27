import type { Currency } from '@expenses/contracts';

import { Choices } from '../../ui/Choices';
import { CURRENCIES, CURRENCY_NAMES, CURRENCY_SYMBOLS } from './money';

const OPTIONS = CURRENCIES.map((currency) => ({
  value: currency,
  label: CURRENCY_SYMBOLS[currency],
  spokenLabel: `${CURRENCY_SYMBOLS[currency]}, ${CURRENCY_NAMES[currency]}`,
}));

type CurrencyChoiceProps = {
  value: Currency;
  onChange: (currency: Currency) => void;
  /** Enter on web. */
  onSubmit: () => void;
};

/** The currency of the amount, shown inside its field. */
export function CurrencyChoice(props: CurrencyChoiceProps) {
  return <Choices label="Moneda" options={OPTIONS} segmented {...props} />;
}
