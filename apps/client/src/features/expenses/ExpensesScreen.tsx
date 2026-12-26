import type { Expense, MonthExpensesResponse } from '@expenses/contracts';
import { useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { ExpenseRow } from '../../ui/ExpenseRow';
import { IconButton } from '../../ui/IconButton';
import { Menu } from '../../ui/Menu';
import { Notice } from '../../ui/Notice';
import { colors, contentWidth, fonts, spacing, textStyles } from '../../ui/tokens';
import { CatMascot } from '../access/CatMascot';
import { useSession } from '../access/SessionProvider';
import { AddExpense } from './AddExpense';
import { dayLabel, monthName, monthOf, shiftMonth, toDateString } from './dates';
import { formatAmount } from './money';
import { useMonthExpenses } from './useMonthExpenses';

const isWeb = Platform.OS === 'web';

export function ExpensesScreen() {
  const { signOut } = useSession();
  const [month, setMonth] = useState(() => monthOf(toDateString(new Date())));
  const { state, reload } = useMonthExpenses(month);
  const [adding, setAdding] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutFailed(false);
    try {
      await signOut();
    } catch {
      setSignOutFailed(true);
      setSigningOut(false);
    }
  }

  // Closes the form on a freshly loaded month. Changing the month loads it too.
  function showMonth(target: string) {
    setAdding(false);
    if (target === month) void reload(month);
    else setMonth(target);
  }

  const { data, failed, loading } = state;
  const addButton = <Button label="Agregar gasto" onPress={() => setAdding(true)} />;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={[styles.column, styles.header]}>
        <Text accessibilityRole="header" style={[textStyles.heading, styles.title]}>
          Gastos
        </Text>
        {isWeb ? addButton : null}
        <Menu busy={signingOut} items={[{ label: 'Cerrar sesión', onPress: handleSignOut }]} />
      </View>

      <ScrollView style={styles.fill}>
        <View style={[styles.column, styles.content]}>
          {signOutFailed ? <Notice tone="error">No se pudo cerrar la sesión. Inténtalo de nuevo.</Notice> : null}

          <View style={styles.monthBar}>
            <IconButton label="Mes anterior" onPress={() => setMonth(shiftMonth(month, -1))}>
              <Chevron path="M15 5l-7 7 7 7" />
            </IconButton>
            <Text accessibilityLiveRegion="polite" accessibilityRole="header" style={[textStyles.heading, styles.month]}>
              {monthName(month)}
            </Text>
            <IconButton label="Mes siguiente" onPress={() => setMonth(shiftMonth(month, 1))}>
              <Chevron path="M9 5l7 7-7 7" />
            </IconButton>
          </View>

          {data ? (
            <>
              {failed ? (
                <>
                  <Notice tone="error">No se pudo actualizar. Ves los últimos datos cargados.</Notice>
                  <Button label="Reintentar" variant="secondary" busy={loading} onPress={() => void reload(month)} />
                </>
              ) : null}
              {data.expenses.length > 0 ? (
                <MonthList data={data} />
              ) : (
                <EmptyState
                  illustration={<CatMascot mood="calm" />}
                  title="Nada por aquí. Sospechoso."
                  message={`No hay gastos en ${monthName(month).toLowerCase()}.`}
                >
                  {/* On Android the footer already offers it. */}
            {isWeb ? addButton : null}
                </EmptyState>
              )}
            </>
          ) : failed && !loading ? (
            <>
              <Notice tone="error">No se pudieron cargar los gastos. Revisa tu conexión.</Notice>
              <Button label="Reintentar" onPress={() => void reload(month)} />
            </>
          ) : (
            <ActivityIndicator accessibilityLabel="Cargando gastos" color={colors.accent} style={styles.loading} />
          )}
        </View>
      </ScrollView>

      {isWeb ? null : <View style={styles.footer}>{addButton}</View>}

      {adding ? (
        <AddExpense
          // A failed attempt may still have been saved, so closing reloads the list.
          onClose={() => showMonth(month)}
          onCreated={(expense) => showMonth(monthOf(expense.spentOn))}
          onShowList={(day) => showMonth(monthOf(day))}
        />
      ) : null}
    </SafeAreaView>
  );
}

function MonthList({ data }: { data: MonthExpensesResponse }) {
  const today = toDateString(new Date());
  // The API already orders the expenses, so each day is one run of them.
  const days: { day: string; expenses: Expense[] }[] = [];
  for (const expense of data.expenses) {
    const last = days.at(-1);
    if (last?.day === expense.spentOn) last.expenses.push(expense);
    else days.push({ day: expense.spentOn, expenses: [expense] });
  }

  return (
    <>
      <View>
        <Text style={textStyles.secondary}>Total</Text>
        <Text style={[textStyles.title, styles.total]}>{formatAmount(data.totalCents)}</Text>
      </View>
      {days.map(({ day, expenses }) => (
        <View key={day}>
          <Text accessibilityRole="header" style={[textStyles.secondary, styles.day]}>
            {dayLabel(day, today)}
          </Text>
          {expenses.map((expense) => (
            <ExpenseRow
              key={expense.id}
              description={expense.description}
              amount={formatAmount(expense.amountCents)}
            />
          ))}
        </View>
      ))}
    </>
  );
}

function Chevron({ path }: { path: string }) {
  return (
    <Svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors.text}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d={path} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  column: { width: '100%', maxWidth: contentWidth, alignSelf: 'center', paddingHorizontal: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  title: { flex: 1 },
  content: { gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  monthBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  month: { flex: 1, textAlign: 'center' },
  total: { fontVariant: ['tabular-nums'] },
  day: { fontFamily: fonts.semibold, paddingTop: spacing.sm },
  loading: { paddingVertical: spacing.lg },
  footer: { padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
});
