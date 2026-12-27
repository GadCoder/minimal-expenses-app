import type { Category } from '@expenses/contracts';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, type TextInputInstance, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '../../api/client';
import { BackHeader } from '../../ui/BackHeader';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { FormDialog } from '../../ui/FormDialog';
import { Notice } from '../../ui/Notice';
import { RowAction } from '../../ui/RowAction';
import { TextField } from '../../ui/TextField';
import { colors, contentWidth, spacing, textStyles } from '../../ui/tokens';
import { useCategories } from './CategoriesProvider';
import { describeNameFailure, describeRemoveFailure, nameError } from './failures';

const statusOf = (error: unknown) => (error instanceof ApiError ? error.status : null);
const conflictOf = (error: unknown) => (error instanceof ApiError ? error.conflict : undefined);

export function CategoriesScreen() {
  const { categories, loading, failed, reload, create, remove } = useCategories();
  const [name, setName] = useState('');
  const [addError, setAddError] = useState<string>();
  const [addFailure, setAddFailure] = useState<string | null>(null);
  const [removeFailure, setRemoveFailure] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Category | null>(null);
  const [confirming, setConfirming] = useState<Category | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function add() {
    if (submitting.current) return;
    const invalid = nameError(name);
    setAddError(invalid);
    setAddFailure(null);
    if (invalid) return;
    submitting.current = true;
    setAdding(true);
    try {
      await create(name.trim());
      setName('');
    } catch (error) {
      setAddFailure(describeNameFailure(statusOf(error), conflictOf(error)));
    }
    setAdding(false);
    submitting.current = false;
  }

  async function deleteOne(id: string) {
    if (submitting.current) return;
    submitting.current = true;
    setRemoving(id);
    setRemoveFailure(null);
    try {
      await remove(id);
    } catch (error) {
      setRemoveFailure(describeRemoveFailure(statusOf(error)));
    }
    setRemoving(null);
    submitting.current = false;
  }

  const active = categories?.filter((category) => !category.deleted);
  const busy = adding || removing !== null;

  return (
    <SafeAreaView style={styles.screen}>
      <BackHeader title="Categorías" />

      <ScrollView style={styles.fill} keyboardShouldPersistTaps="handled">
        <View style={[styles.column, styles.content]}>
          <TextField
            label="Nueva categoría"
            error={addError}
            value={name}
            onChangeText={(value) => {
              setName(value);
              setAddError(undefined);
              setAddFailure(null);
            }}
            autoComplete="off"
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={() => void add()}
          />
          {addFailure ? <Notice tone="error">{addFailure}</Notice> : null}
          <Button label="Agregar categoría" busy={adding} disabled={busy} onPress={() => void add()} />

          {removeFailure ? <Notice tone="error">{removeFailure}</Notice> : null}
          {failed ? (
            <>
              <Notice tone="error">
                {active
                  ? 'No se pudo actualizar la lista. Para administrar categorías se necesita conexión.'
                  : 'No se pudieron cargar las categorías. Se necesita conexión con el servidor.'}
              </Notice>
              <Button label="Reintentar" variant="secondary" busy={loading} onPress={() => void reload()} />
            </>
          ) : null}
          {!active && !failed ? (
            <ActivityIndicator accessibilityLabel="Cargando categorías" color={colors.accent} style={styles.loading} />
          ) : null}

          {active?.length === 0 ? (
            <Text style={[textStyles.secondary, styles.empty]}>No hay categorías. Agrega la primera.</Text>
          ) : null}
          {active && active.length > 0 ? (
            <View role="list">
              {active.map((category) => (
                <View key={category.id} role="listitem" style={styles.row}>
                  <Text style={[textStyles.body, styles.name]}>{category.name}</Text>
                  {removing === category.id ? (
                    <ActivityIndicator accessibilityLabel={`Eliminando ${category.name}`} color={colors.accent} />
                  ) : null}
                  <RowAction
                    label="Renombrar"
                    name={category.name}
                    disabled={busy}
                    onPress={() => setRenaming(category)}
                  />
                  <RowAction
                    label="Eliminar"
                    name={category.name}
                    disabled={busy}
                    destructive
                    onPress={() => setConfirming(category)}
                  />
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {renaming ? <RenameCategory category={renaming} onClose={() => setRenaming(null)} /> : null}

      {confirming ? (
        <ConfirmDialog
          title={`¿Eliminar «${confirming.name}»?`}
          message="Los gastos que tienen esta categoría la conservan, pero ya no se podrá elegir."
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

function RenameCategory({ category, onClose }: { category: Category; onClose: () => void }) {
  const { rename } = useCategories();
  const [name, setName] = useState(category.name);
  const [invalid, setInvalid] = useState<string>();
  const [failure, setFailure] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const input = useRef<TextInputInstance>(null);

  async function save() {
    if (submitting.current || gone) return;
    const problem = nameError(name);
    setInvalid(problem);
    setFailure(null);
    if (problem) return;
    if (name.trim() === category.name) return onClose();
    submitting.current = true;
    setBusy(true);
    try {
      await rename(category.id, name.trim());
      onClose();
    } catch (error) {
      const status = statusOf(error);
      setFailure(describeNameFailure(status, conflictOf(error)));
      setGone(status === 404);
      setBusy(false);
      submitting.current = false;
    }
  }

  return (
    <FormDialog title="Renombrar categoría" busy={busy} onClose={onClose} initialFocus={input}>
      <TextField
        ref={input}
        label="Nombre"
        error={invalid}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setInvalid(undefined);
        }}
        autoComplete="off"
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={() => void save()}
      />
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      {gone ? (
        <Button label="Volver a la lista" onPress={onClose} />
      ) : (
        <Button label="Guardar" busy={busy} onPress={() => void save()} />
      )}
    </FormDialog>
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
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  // Long words must wrap instead of pushing the actions off the screen.
  name: { flex: 1, minWidth: 0 },
});
