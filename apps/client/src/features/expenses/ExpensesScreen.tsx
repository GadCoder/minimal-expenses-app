import { useState } from 'react';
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
import { AddExpense } from './AddExpense';
import { dayLabel, monthName, monthOf, shiftMonth, toDateString } from './dates';
import { formatAmount } from './money';
import { type MonthRow, type MonthView, monthView } from './monthView';
import { ReviewExpense } from './ReviewExpense';
import { useMonthExpenses } from './useMonthExpenses';

const isWeb = Platform.OS === 'web';

export function ExpensesScreen() {
  const { signOut } = useSession();
  const [month, setMonth] = useState(() => monthOf(toDateString(new Date())));
  const { state, reload } = useMonthExpenses(month);
  const offline = useOffline();
  const [adding, setAdding] = useState(false);
  const [reviewing, setReviewing] = useState<string | null>(null);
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
    setReviewing(null);
    if (target === month) void reload(month);
    else setMonth(target);
  }

  const { data, failed, loading } = state;
  const view = monthView(month, data, offline?.expenses ?? []);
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
            <MonthList view={view} onReview={setReviewing} />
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

      {reviewing ? (
        <ReviewExpense
          id={reviewing}
          // A discarded expense may still have been saved, so closing reloads the list.
          onClose={() => showMonth(month)}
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

function MonthList({ view, onReview }: { view: MonthView; onReview: (id: string) => void }) {
  const today = toDateString(new Date());
  const { days, totalCents, pendingCount, pendingCents } = view;
  const row = ({ key, id, description, amountCents, local }: MonthRow) => (
    <ExpenseRow
      key={key}
      description={description}
      amount={formatAmount(amountCents)}
      status={local && STATUSES[local]}
      onPress={local && (() => onReview(id))}
    />
  );

  return (
    <>
      {totalCents !== undefined || pendingCount > 0 ? (
        <View>
          {/* Without the synchronized expenses there is no total to show. */}
          {totalCents !== undefined ? (
            <>
              <Text style={textStyles.secondary}>Total</Text>
              <Text style={[textStyles.title, styles.total]}>{formatAmount(totalCents)}</Text>
            </>
          ) : null}
          {pendingCount > 0 ? (
            <Text style={textStyles.secondary}>
              {`${pendingCount} ${pendingCount === 1 ? 'pendiente' : 'pendientes'} · ${formatAmount(pendingCents)}`}
            </Text>
          ) : null}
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
  total: { fontVariant: ['tabular-nums'] },
  day: { fontFamily: fonts.semibold, paddingTop: spacing.sm },
  loading: { paddingVertical: spacing.lg },
  footer: { padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
});
