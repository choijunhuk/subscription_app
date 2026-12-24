import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { enabledSocials, type Social } from '@/lib/social-login';

// 색과 문구는 각 회사의 로그인 버튼 안내를 따른다. 밝은 화면과 어두운 화면에서 똑같이 보인다.
const STYLE: Record<Social, { title: string; background: string; color: string; border: string; logo: number }> = {
  kakao: {
    title: '카카오 로그인',
    background: '#FEE500',
    color: '#191919',
    border: '#FEE500',
    logo: require('@/assets/logos/login-kakao.svg'),
  },
  google: {
    title: 'Google 계정으로 로그인',
    background: '#FFFFFF',
    color: '#1F1F1F',
    border: '#747775',
    logo: require('@/assets/logos/login-google.svg'),
  },
  naver: {
    title: '네이버 로그인',
    background: '#03C75A',
    color: '#FFFFFF',
    border: '#03C75A',
    logo: require('@/assets/logos/login-naver.svg'),
  },
};

export function SocialButtons({ busy, onPress }: { busy: string | null; onPress: (social: Social) => void }) {
  if (enabledSocials.length === 0) return null;
  return (
    <View style={styles.list}>
      {enabledSocials.map((social) => {
        const s = STYLE[social];
        return (
          <Pressable
            key={social}
            accessibilityRole="button"
            accessibilityLabel={s.title}
            accessibilityState={{ disabled: busy !== null, busy: busy === social }}
            disabled={busy !== null}
            onPress={() => onPress(social)}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: s.background, borderColor: s.border, opacity: busy !== null ? 0.45 : pressed ? 0.8 : 1 },
            ]}>
            <Image source={s.logo} style={styles.logo} contentFit="contain" accessible={false} />
            {busy === social ? (
              <ActivityIndicator color={s.color} />
            ) : (
              <ThemedText style={[styles.title, { color: s.color }]}>{s.title}</ThemedText>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  button: {
    minHeight: 52,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 48,
  },
  logo: { position: 'absolute', left: 18, width: 20, height: 20 },
  title: { fontSize: 17, fontWeight: 600 },
});
