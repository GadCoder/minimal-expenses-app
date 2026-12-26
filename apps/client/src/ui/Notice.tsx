import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, textStyles } from './tokens';

type NoticeProps = {
  tone: 'error' | 'info';
  children: string;
};

export function Notice({ tone, children }: NoticeProps) {
  return (
    <View accessibilityLiveRegion="polite" role={tone === 'error' ? 'alert' : 'status'} style={[styles.notice, styles[tone]]}>
      <Text style={[textStyles.body, styles[`${tone}Text`]]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { padding: spacing.md, borderRadius: radius },
  error: { backgroundColor: colors.errorSoft },
  errorText: { color: colors.error },
  info: { backgroundColor: colors.accentSoft },
  infoText: { color: colors.text },
});
