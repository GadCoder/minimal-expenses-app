import { useId, useLayoutEffect, useRef } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { Button } from './Button';
import type { ConfirmDialogProps } from './confirmDialogProps';
import { colors, radius, spacing, textStyles } from './tokens';

/** react-native-web's `Alert` does nothing, so the web asks in a modal dialog of its own. */
export function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<ViewInstance>(null);
  const titleId = useId();
  const messageId = useId();

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // The safe choice has the focus.
    cancel.current?.focus();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      style={{
        width: 'calc(100% - 32px)',
        maxWidth: 400,
        padding: 0,
        border: `1px solid ${colors.divider}`,
        borderRadius: radius,
        backgroundColor: colors.background,
      }}
      // The form's dialog must not see these, or Escape would close the form too.
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onCancel();
      }}
      onCancel={(event) => {
        event.stopPropagation();
        event.preventDefault();
        onCancel();
      }}
    >
      <View style={styles.content}>
        <Text nativeID={titleId} accessibilityRole="header" style={textStyles.heading}>
          {title}
        </Text>
        <Text nativeID={messageId} style={textStyles.body}>
          {message}
        </Text>
        <Button label={confirmLabel} variant="destructive" onPress={onConfirm} />
        <Button ref={cancel} label="Cancelar" variant="secondary" onPress={onCancel} />
      </View>
    </dialog>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
});
