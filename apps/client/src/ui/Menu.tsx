import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { IconButton } from './IconButton';
import { colors, contentWidth, controlHeight, radius, spacing, textStyles } from './tokens';

type MenuProps = {
  items: { label: string; onPress: () => void }[];
  busy?: boolean;
};

/** A menu that opens under the button at the right end of a screen's header. */
export function Menu({ items, busy }: MenuProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <IconButton label="Más opciones" expanded={open} busy={busy} onPress={() => setOpen(true)}>
        <Svg width={24} height={24} viewBox="0 0 24 24" fill={colors.text}>
          <Circle cx={12} cy={5} r={2} />
          <Circle cx={12} cy={12} r={2} />
          <Circle cx={12} cy={19} r={2} />
        </Svg>
      </IconButton>
      {open ? (
        // The modal closes on Escape and the Android back button, and returns focus to the button.
        <Modal
          transparent
          statusBarTranslucent
          navigationBarTranslucent
          aria-label="Opciones"
          onRequestClose={close}
        >
          <SafeAreaView style={styles.fill}>
            <View style={styles.column}>
              <View role="menu" style={styles.panel}>
                {items.map((item) => (
                  <Pressable
                    key={item.label}
                    role="menuitem"
                    onPress={() => {
                      close();
                      item.onPress();
                    }}
                    style={({ pressed }) => [styles.item, pressed && styles.pressed]}
                  >
                    <Text style={textStyles.body}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </SafeAreaView>
          {/* After the menu, so that it takes focus first. */}
          <Pressable aria-label="Cerrar menú" tabIndex={-1} onPress={close} style={styles.backdrop} />
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, zIndex: 1, pointerEvents: 'box-none' },
  column: {
    width: '100%',
    maxWidth: contentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + controlHeight + spacing.xs,
    alignItems: 'flex-end',
    pointerEvents: 'box-none',
  },
  panel: {
    minWidth: 200,
    paddingVertical: spacing.xs,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
  },
  item: { minHeight: controlHeight, justifyContent: 'center', paddingHorizontal: spacing.md },
  pressed: { backgroundColor: colors.surfaceMuted },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});
