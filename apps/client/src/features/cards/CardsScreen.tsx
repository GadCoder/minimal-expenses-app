import type { Card } from '@expenses/contracts';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '../../api/client';
import { BackHeader } from '../../ui/BackHeader';
import { Button } from '../../ui/Button';
import { CardBrandIcon } from '../../ui/CardBrandIcon';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Notice } from '../../ui/Notice';
import { RowAction } from '../../ui/RowAction';
import { colors, contentWidth, spacing, textStyles } from '../../ui/tokens';
import { describeCardRemoveFailure } from './cardForm';
import { CardFormDialog } from './CardFormDialog';
import { useCards } from './CardsProvider';
import { cardLabel, cardSpokenLabel, DIRECT_PAYMENT } from './options';

export function CardsScreen() {
  const { cards, loading, failed, reload, remove } = useCards();
  const [removeFailure, setRemoveFailure] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // The card being edited, or `new`.
  const [editing, setEditing] = useState<Card | 'new' | null>(null);
  const [confirming, setConfirming] = useState<Card | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function deleteOne(id: string) {
    if (submitting.current) return;
    submitting.current = true;
    setRemoving(id);
    setRemoveFailure(null);
    try {
      await remove(id);
    } catch (error) {
      setRemoveFailure(describeCardRemoveFailure(error instanceof ApiError ? error.status : null));
    }
    setRemoving(null);
    submitting.current = false;
  }

  const active = cards?.filter((card) => !card.deleted);
  const busy = removing !== null;

  return (
    <SafeAreaView style={styles.screen}>
      <BackHeader title="Tarjetas" />

      <ScrollView style={styles.fill}>
        <View style={[styles.column, styles.content]}>
          <Button label="Agregar tarjeta" disabled={busy} onPress={() => setEditing('new')} />

          {removeFailure ? <Notice tone="error">{removeFailure}</Notice> : null}
          {failed ? (
            <>
              <Notice tone="error">
                {active
                  ? 'No se pudo actualizar la lista. Para administrar tarjetas se necesita conexión.'
                  : 'No se pudieron cargar las tarjetas. Se necesita conexión con el servidor.'}
              </Notice>
              <Button label="Reintentar" variant="secondary" busy={loading} onPress={() => void reload()} />
            </>
          ) : null}
          {!active && !failed ? (
            <ActivityIndicator accessibilityLabel="Cargando tarjetas" color={colors.accent} style={styles.loading} />
          ) : null}

          {active?.length === 0 ? (
            <Text style={[textStyles.secondary, styles.empty]}>
              {`No tienes tarjetas. Los gastos se registran como ${DIRECT_PAYMENT}.`}
            </Text>
          ) : null}
          {active && active.length > 0 ? (
            <View role="list">
              {active.map((card) => (
                <View key={card.id} role="listitem" style={styles.row}>
                  <View style={styles.card}>
                    <CardBrandIcon brand={card.brand} width={40} />
                    <View style={styles.text}>
                      <Text aria-label={cardSpokenLabel(card)} style={textStyles.body}>
                        {cardLabel(card)}
                      </Text>
                      <Text style={textStyles.secondary}>
                        {`Cierre: día ${card.closingDay} · Pago: día ${card.paymentDay}`}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.actions}>
                    {removing === card.id ? (
                      <ActivityIndicator accessibilityLabel={`Eliminando ${cardLabel(card)}`} color={colors.accent} />
                    ) : null}
                    <RowAction
                      label="Editar"
                      name={cardSpokenLabel(card)}
                      disabled={busy}
                      onPress={() => setEditing(card)}
                    />
                    <RowAction
                      label="Eliminar"
                      name={cardSpokenLabel(card)}
                      disabled={busy}
                      destructive
                      onPress={() => setConfirming(card)}
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {editing ? (
        <CardFormDialog card={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
      ) : null}

      {confirming ? (
        <ConfirmDialog
          title={`¿Eliminar «${cardLabel(confirming)}»?`}
          message="Los gastos pagados con esta tarjeta la conservan, pero ya no se podrá elegir."
          confirmLabel="Eliminar"
          onConfirm={() => {
            setConfirming(null);
            void deleteOne(confirming.id);
          }}
          onCancel={() => setConfirming(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  column: { width: '100%', maxWidth: contentWidth, alignSelf: 'center', paddingHorizontal: spacing.md },
  content: { gap: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  loading: { paddingVertical: spacing.lg },
  empty: { textAlign: 'center', paddingVertical: spacing.lg },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  // On narrow screens the actions move under the card.
  card: { flexGrow: 1, flexShrink: 1, flexBasis: 220, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, minWidth: 0, gap: spacing.xs },
  actions: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
});
