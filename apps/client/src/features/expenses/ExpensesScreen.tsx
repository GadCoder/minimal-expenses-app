import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useOffline } from '../../offline/offlineContext';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { ExpenseRow } from '../../ui/ExpenseRow';
import { IconButton } from '../../ui/IconButton';
import { Menu } from '../../ui/Menu';
import { Notice } from '../../ui/Notice';
import { colors, contentWidth, fonts, spacing, textStyles } from '../../ui/tokens';
import { CatMascot } from '../access/CatMascot';
import { useSession } from '../access/SessionProvider';
import { useCards } from '../cards/CardsProvider';
import { rowCard } from '../cards/options';
import { useCategories } from '../categories/CategoriesProvider';
import { categoryName } from '../categories/options';
import { AddExpense } from './AddExpense';
import { EditExpense, type Outcome } from './EditExpense';
import { dayLabel, longDate, monthName, monthOf, shiftMonth, shortDate, toDateString } from './dates';
import { CURRENCY_NAMES, formatAmount } from './money';
import { categorySummaries, type MonthRow, type MonthView, monthView } from './monthView';
import { ReviewExpense } from './ReviewExpense';
import { useMonthExpenses } from './useMonthExpenses';

const isWeb = Platform.OS === 'web';

export function ExpensesScreen() {
  const { signOut } = useSession();
  const [month, setMonth] = useState(() => monthOf(toDateString(new Date())));
  const [adding, setAdding] = useState(false);
  // The synchronized expense as it was listed when its form opened.
  const [editing, setEditing] = useState<MonthRow | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const { state, reload, forget } = useMonthExpenses(month, reviewing !== null);
  const offline = useOffline();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  async function handleSignOut() {
    if (!offline) return endOwnSession();
    const count = await offline.count().catch(() => offline.expenses?.length ?? 0);
    if (count === 0) return endOwnSession();
    Alert.alert(
      'Cerrar sesión',
      `Tienes ${count === 1 ? '1 gasto sin sincronizar, que se queda' : `${count} gastos sin sincronizar, que se quedan`} en este dispositivo. Los pendientes se envían cuando vuelvas a iniciar sesión.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cerrar sesión', onPress: () => void endOwnSession() },
      ],
    );
  }

  async function endOwnSession() {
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
    setEditing(null);
    setReviewing(null);
    if (target === month) void reload(month);
    else setMonth(target);
  }

  // Leaves a form that may have changed saved expenses, without showing outdated ones.
  function closeForm(outcome: Outcome = 'unchanged') {
    // Without knowing, the month stays visible until it loads again, which may fail.
    if (outcome !== 'unchanged') forget(outcome === 'unknown' ? month : undefined);
    showMonth(month);
  }

  function showSaved(day: string) {
    forget();
    showMonth(monthOf(day));
  }

  const { data, failed, loading } = state;
  const view = monthView(month, data, offline?.expenses ?? []);
  // Every load of expenses may bring categories and cards that changed on another device.
  const { categories, reload: reloadCategories } = useCategories();
  const { cards, reload: reloadCards } = useCards();
  useEffect(() => {
    void reloadCategories();
    void reloadCards();
  }, [data, reloadCategories, reloadCards]);
  const summaries = categorySummaries(data?.expenses ?? [], categories);
  const hasRows = view.days.length > 0;
  // "Nothing here" is only true once both the API and the device have answered.
  const empty = data !== undefined && !hasRows && (!offline || offline.expenses !== null);
  const addButton = <Button label="Agregar gasto" onPress={() => setAdding(true)} />;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={[styles.column, styles.header]}>
        <Text accessibilityRole="header" style={[textStyles.heading, styles.title]}>
          Gastos
        </Text>
        {isWeb ? addButton : null}
        <Menu
          busy={signingOut}
          items={[
            { label: 'Categorías', onPress: () => router.push('/categories') },
            { label: 'Tarjetas', onPress: () => router.push('/cards') },
            { label: 'Cerrar sesión', onPress: handleSignOut },
          ]}
        />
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

          {offline?.readFailed ? (
            <Notice tone="error">No se pudieron leer los gastos guardados en este dispositivo.</Notice>
          ) : null}

          {data && failed ? (
            <>
              {/* Being offline is expected on Android, so it is not shown as an error. */}
              <Notice tone={offline ? 'info' : 'error'}>No se pudo actualizar. Ves los últimos datos cargados.</Notice>
              <Button label="Reintentar" variant="secondary" busy={loading} onPress={() => void reload(month)} />
            </>
          ) : null}

          {!data && failed && !loading ? (
            offline ? (
              <>
                <Notice tone="info">
                  No se pudieron cargar los gastos sincronizados. Se necesita conexión para verlos.
                </Notice>
                <Button label="Reintentar" variant="secondary" onPress={() => void reload(month)} />
              </>
            ) : (
              <>
                <Notice tone="error">No se pudieron cargar los gastos. Revisa tu conexión.</Notice>
                <Button label="Reintentar" onPress={() => void reload(month)} />
              </>
            )
          ) : null}

          {!data && (loading || !failed) ? (
            <ActivityIndicator accessibilityLabel="Cargando gastos" color={colors.accent} style={styles.loading} />
          ) : null}

          {empty ? (
            <EmptyState
              illustration={<CatMascot mood="calm" />}
              title="Nada por aquí. Sospechoso."
              message={`No hay gastos en ${monthName(month).toLowerCase()}.`}
            >
              {/* On Android the footer already offers it. */}
              {isWeb ? addButton : null}
            </EmptyState>
          ) : data || hasRows ? (
            <MonthList
              view={view}
              summaries={summaries}
              categoryOf={(id) => categoryName(categories, id)}
              cardOf={(id) => rowCard(cards, id)}
              onEdit={setEditing}
              onReview={setReviewing}
            />
          ) : null}
        </View>
      </ScrollView>

      {isWeb ? null : <View style={styles.footer}>{addButton}</View>}

      {adding ? (
        <AddExpense
          // A failed attempt may still have been saved, so closing reloads the list.
          onClose={() => showMonth(month)}
          onSaved={(day) => showMonth(monthOf(day))}
          onShowList={(day) => showMonth(monthOf(day))}
        />
      ) : null}

      {editing ? <EditExpense expense={editing} onClose={closeForm} onDone={showSaved} /> : null}

      {reviewing ? (
        <ReviewExpense
          id={reviewing}
          // A discarded expense may still have been saved, so closing reloads the list.
          onClose={closeForm}
          onDone={showSaved}
          onShowList={(day) => showMonth(monthOf(day))}
        />
      ) : null}
    </SafeAreaView>
  );
}

const STATUSES = {
  pending: { label: 'Pendiente de sincronizar', tone: 'warning' },
  rejected: { label: 'No se pudo sincronizar · Revisar', tone: 'error' },
} as const;

type MonthListProps = {
  view: MonthView;
  summaries: ReturnType<typeof categorySummaries>;
  categoryOf: (id: string | null) => string | undefined;
  cardOf: (id: string) => ReturnType<typeof rowCard>;
  onEdit: (row: MonthRow) => void;
  onReview: (id: string) => void;
};

function MonthList({ view, summaries, categoryOf, cardOf, onEdit, onReview }: MonthListProps) {
  const today = toDateString(new Date());
  const { days, totals, pending } = view;
  const row = (item: MonthRow) => {
    const { key, id, description, amountCents, currency, local } = item;
    const amount = formatAmount(amountCents, currency);
    const category = categoryOf(item.categoryId);
    const card = item.cardId ? cardOf(item.cardId) : undefined;
    const { paymentDate } = item;
    const due = paymentDate ? `Se paga el ${shortDate(paymentDate, item.spentOn)}` : undefined;
    const spoken = [description, amount, category, card?.spokenLabel, paymentDate && `se paga el ${longDate(paymentDate)}`]
      .filter(Boolean)
      .join(', ');
    const status = local && STATUSES[local];
    return (
      <ExpenseRow
        key={key}
        description={description}
        category={category}
        payment={card && { brand: card.brand, label: card.label, due }}
        amount={amount}
        status={status}
        accessibilityLabel={
          status ? `Revisar ${spoken}. ${status.label}` : `Editar ${spoken}`
        }
        onPress={() => (local ? onReview(id) : onEdit(item))}
      />
    );
  };

  return (
    <>
      {totals || pending.length > 0 ? (
        <View>
          {/* Without the synchronized expenses there is no total to show. */}
          {totals ? (
            <>
              <Text style={textStyles.secondary}>Total</Text>
              {/* Side by side while they fit, never added together. */}
              <View style={styles.totals}>
                {totals.map(({ currency, cents }) => (
                  <Text key={currency} style={[textStyles.title, styles.total]}>
                    {formatAmount(cents, currency)}
                  </Text>
                ))}
              </View>
            </>
          ) : null}
          {pending.map(({ currency, count, cents }) => (
            <Text key={currency} style={textStyles.secondary}>
              {`${count} ${count === 1 ? 'pendiente' : 'pendientes'} · ${formatAmount(cents, currency)}`}
            </Text>
          ))}
          {summaries.map(({ currency, items }, index) => (
            <View
              key={currency}
              role="list"
              aria-label={`Total por categoría en ${CURRENCY_NAMES[currency]}`}
              style={[styles.summary, index > 0 && styles.nextSummary]}
            >
              {items.map((item) => (
                <View key={item.id ?? ''} role="listitem" style={styles.summaryItem}>
                  <Text style={textStyles.secondary}>
                    {`${item.name} `}
                    <Text style={styles.summaryAmount}>{formatAmount(item.cents, currency)}</Text>
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {days.map(({ day, rows }) => (
        <View key={day}>
          <Text accessibilityRole="header" style={[textStyles.secondary, styles.day]}>
            {dayLabel(day, today)}
          </Text>
          {rows.map(row)}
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
  totals: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg },
  total: { fontVariant: ['tabular-nums'] },
  summary: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs, paddingTop: spacing.sm },
  // The other currency's categories.
  nextSummary: { marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  summaryItem: { maxWidth: '100%' },
  summaryAmount: { fontFamily: fonts.heading, color: colors.text, fontVariant: ['tabular-nums'] },
  day: { fontFamily: fonts.semibold, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  loading: { paddingVertical: spacing.lg },
  footer: { padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
});
