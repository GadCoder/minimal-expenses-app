import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { IconButton } from './IconButton';
import { colors, contentWidth, spacing, textStyles } from './tokens';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** The header of a screen reached from the menu. */
export function BackHeader({ title }: { title: string }) {
  return (
    <View style={styles.header}>
      <IconButton label="Volver" onPress={goBack}>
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
          <Path d="M15 5l-7 7 7 7" />
        </Svg>
      </IconButton>
      <Text accessibilityRole="header" style={[textStyles.heading, styles.title]}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    width: '100%',
    maxWidth: contentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  title: { flex: 1 },
});
