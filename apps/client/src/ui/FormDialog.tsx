import { useEffect, useRef } from 'react';
import { Modal } from 'react-native';

import type { FormDialogProps } from './formDialogProps';
import { FormHeader } from './FormHeader';
import { Screen } from './Screen';

/** A full screen form. The Android back button closes it. */
export function FormDialog({ title, busy, onClose, initialFocus, children }: FormDialogProps) {
  const close = () => {
    if (!busy) onClose();
  };
  const focusing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(focusing.current), []);

  return (
    <Modal
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
      // At once, Android moves the focus but ignores the keyboard, because the modal's window
      // does not have it yet.
      onShow={() => {
        focusing.current = setTimeout(() => initialFocus.current?.focus(), 100);
      }}
    >
      <Screen>
        <FormHeader title={title} onCancel={close} />
        {children}
      </Screen>
    </Modal>
  );
}
