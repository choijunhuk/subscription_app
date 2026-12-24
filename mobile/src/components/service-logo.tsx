import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { logoFor } from '@/lib/logos';

/** 서비스 로고. 로고가 없는 가맹점은 이름의 첫 글자를 보여 준다. 이름은 항상 옆에 글자로 따로 적는다. */
export function ServiceLogo({
  serviceKey,
  name,
  size = 56,
}: {
  serviceKey?: string | null;
  name: string;
  size?: number;
}) {
  const theme = useTheme();
  const source = logoFor(serviceKey, name);
  const box = { width: size, height: size, borderRadius: size * 0.23, borderColor: theme.line };

  if (source) {
    return <Image source={source} style={[styles.box, box]} contentFit="cover" accessible={false} />;
  }
  return (
    <View style={[styles.box, styles.letter, box, { backgroundColor: theme.backgroundSelected }]}>
      <ThemedText style={{ fontSize: size * 0.42, lineHeight: size * 0.56, fontWeight: 700 }}>
        {name.trim().charAt(0).toUpperCase() || '?'}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: StyleSheet.hairlineWidth, borderCurve: 'continuous', overflow: 'hidden' },
  letter: { alignItems: 'center', justifyContent: 'center' },
});
