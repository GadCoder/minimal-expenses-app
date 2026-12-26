import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';

import type { ConfirmDialogProps } from './confirmDialogProps';

/** Asks before a destructive action with a native alert. It opens when mounted. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const { title, message, confirmLabel } = latest.current;
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => latest.current.onCancel() },
        { text: confirmLabel, style: 'destructive', onPress: () => latest.current.onConfirm() },
      ],
      { cancelable: true, onDismiss: () => latest.current.onCancel() },
    );
  }, []);

  return null;
}
