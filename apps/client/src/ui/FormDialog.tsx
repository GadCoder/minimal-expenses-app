import { Modal } from 'react-native';

import type { FormDialogProps } from './formDialogProps';
import { FormHeader } from './FormHeader';
import { Screen } from './Screen';

/** A full screen form. The Android back button closes it. */
export function FormDialog({ title, busy, onClose, initialFocus, children }: FormDialogProps) {
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
      onShow={() => initialFocus.current?.focus()}
    >
      <Screen>
        <FormHeader title={title} onCancel={close} />
        {children}
      </Screen>
    </Modal>
  );
}
