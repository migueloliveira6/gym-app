import { Text as RNText, type TextProps } from 'react-native';

import { fontFamily, type FontWeight } from './fonts';
import { colors, tabularNums } from './theme';

type Props = TextProps & {
  size?: number;
  weight?: FontWeight;
  color?: string;
  /** Digits of equal width, for numbers that change in place. */
  tabular?: boolean;
};

/** The app's text: Figtree, tightened a little at display sizes. */
export function Text({ size = 16, weight = 500, color = colors.text, tabular, style, ...props }: Props) {
  const large = size >= 28;
  return (
    <RNText
      maxFontSizeMultiplier={large ? 1.2 : undefined} // big enough already, and it has to fit
      {...props}
      style={[
        {
          color,
          fontFamily: fontFamily[weight],
          fontSize: size,
          lineHeight: Math.round(size * (large ? 1.08 : 1.35)),
          letterSpacing: large ? size * -0.026 : 0,
        },
        tabular && tabularNums,
        style,
      ]}
    />
  );
}
