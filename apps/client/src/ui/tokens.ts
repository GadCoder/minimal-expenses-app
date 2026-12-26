import { StyleSheet } from 'react-native';

// Values from docs/DESIGN.md. Add tokens as components need them.
export const colors = {
  background: '#FFFFFF',
  text: '#111111',
  textMuted: '#666666',
  divider: '#E5E5E5',
  border: '#8C8C8C',
  surfaceMuted: '#EEEEEE',
  accent: '#1D4ED8',
  accentPressed: '#1E40AF',
  onAccent: '#FFFFFF',
  accentSoft: '#E8EDFB',
  warning: '#854D0E',
  warningSoft: '#FDF3D7',
  error: '#B42318',
  errorSoft: '#FDECEA',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24 };
export const radius = 4;
export const controlHeight = 48;
export const contentWidth = 720;
export const formWidth = 408;
export const fontSizes = { secondary: 14, body: 16, heading: 20, title: 32 };

export const fonts = {
  regular: 'Inter_400Regular',
  semibold: 'Inter_600SemiBold',
  heading: 'SpaceGrotesk_600SemiBold',
};

export const textStyles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: fontSizes.title, lineHeight: 40, color: colors.text },
  heading: { fontFamily: fonts.heading, fontSize: fontSizes.heading, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: fontSizes.body, color: colors.text },
  secondary: { fontFamily: fonts.regular, fontSize: fontSizes.secondary, color: colors.textMuted },
});
