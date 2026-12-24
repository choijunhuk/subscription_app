import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { brandOf, CATEGORY_COLOR, luminanceOf } from '@/lib/brands';

/**
 * 서비스 로고 타일. 로고가 있으면 브랜드 색 배경에 공식 로고,
 * 없으면 카테고리 색 배경에 이름의 첫 글자를 보여 준다.
 */
export function BrandTile({
  serviceKey,
  name,
  category,
  size = 44,
}: {
  serviceKey?: string | null;
  name: string;
  category: string;
  size?: number;
}) {
  const brand = brandOf(serviceKey, name);
  const background = brand ? `#${brand.hex}` : (CATEGORY_COLOR[category] ?? CATEGORY_COLOR.etc);
  // 밝은 브랜드색(예: Spotify 초록)에는 어두운 로고가 더 잘 보인다.
  const logoColor = brand && luminanceOf(brand.hex) > 0.45 ? '#111111' : '#FFFFFF';
  const letter = name.trim().charAt(0).toUpperCase() || '?';
  const radius = size * 0.28;

  return (
    <View
      accessibilityLabel={`${name} 로고`}
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: background,
        },
      ]}>
      {brand ? (
        <Svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24">
          <Path d={brand.path} fill={logoColor} />
        </Svg>
      ) : (
        <Text style={[styles.letter, { fontSize: size * 0.42, lineHeight: size * 0.5 }]}>{letter}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
