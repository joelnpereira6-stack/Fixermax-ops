export const colors = {
  yellow: '#FFC800',
  black: '#141414',
  grey: '#4A4A4A',
  lightGrey: '#BDBDBD',
  white: '#FFFFFF',
  bg: '#F4F4F2',
  line: '#E6E6E3',
  muted: '#6B6B6B',
  danger: '#C62828',
  dangerBg: '#FCE8E8',
  success: '#2E7D32',
  successBg: '#E2F3E5',
  warnText: '#7A5A00',
  warnBg: '#FFF3C4',
  infoText: '#1F4FA3',
  infoBg: '#E3EEFF',
} as const;

export const space = (n: number): number => n * 4;

export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;

export const fonts = {
  heading: 'Saira_700Bold',
  headingHeavy: 'Saira_800ExtraBold_Italic',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodyBold: 'Inter_600SemiBold',
} as const;
