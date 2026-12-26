import { useId, useLayoutEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { FormDialogProps } from './formDialogProps';
import { FormHeader } from './FormHeader';
import { colors, radius, spacing } from './tokens';

/** A modal dialog. The browser traps focus in it and returns focus when it closes. */
export function FormDialog({ title, busy, onClose, initialFocus, children }: FormDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = () => {
    if (!busy) onClose();
  };

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    initialFocus.current?.focus();
    return () => element.close();
  }, [initialFocus]);

  // Clicks on the backdrop do nothing, so entered values are not lost by accident.
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      style={{
        width: 'calc(100% - 32px)',
        maxWidth: 480,
        padding: 0,
        border: `1px solid ${colors.divider}`,
        borderRadius: radius,
        backgroundColor: colors.background,
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
        // Browsers stop honoring a prevented `cancel` on the second Escape, so stop it here.
        event.preventDefault();
        close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <style>{'dialog::backdrop { background: rgba(17, 17, 17, 0.4); }'}</style>
      <View style={styles.content}>
        <FormHeader title={title} titleId={titleId} onCancel={close} />
        {children}
      </View>
    </dialog>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
});
