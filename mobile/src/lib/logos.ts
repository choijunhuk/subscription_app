// 서비스 로고. 외부 로고 서버를 쓰지 않아 오프라인에서도 보이고, 무엇을 구독하는지 밖으로 나가지 않는다.
// 각 회사의 공식 앱 아이콘(App Store)이나 공식 사이트 아이콘이며, 상표권은 각 회사에 있다.
// 추가하려면 assets/logos에 192x192 PNG를 넣고 서비스 키(backend/src/services.ts)로 한 줄 적는다.
import { findService } from '@/lib/backend';

const LOGOS: Record<string, number> = {
  apple: require('@/assets/logos/apple.png'),
  apple_music: require('@/assets/logos/apple_music.png'),
  apple_tv: require('@/assets/logos/apple_tv.png'),
  bugs: require('@/assets/logos/bugs.png'),
  chatgpt: require('@/assets/logos/chatgpt.png'),
  claude: require('@/assets/logos/claude.png'),
  coupang_wow: require('@/assets/logos/coupang_wow.png'),
  cursor: require('@/assets/logos/cursor.png'),
  disney_plus: require('@/assets/logos/disney_plus.png'),
  dropbox: require('@/assets/logos/dropbox.png'),
  duolingo: require('@/assets/logos/duolingo.png'),
  flo: require('@/assets/logos/flo.png'),
  genie: require('@/assets/logos/genie.png'),
  github: require('@/assets/logos/github.png'),
  google_one: require('@/assets/logos/google_one.png'),
  icloud: require('@/assets/logos/icloud.png'),
  laftel: require('@/assets/logos/laftel.png'),
  melon: require('@/assets/logos/melon.png'),
  microsoft_365: require('@/assets/logos/microsoft_365.png'),
  millie: require('@/assets/logos/millie.png'),
  naver_plus: require('@/assets/logos/naver_plus.png'),
  netflix: require('@/assets/logos/netflix.png'),
  nintendo: require('@/assets/logos/nintendo.png'),
  notion: require('@/assets/logos/notion.png'),
  perplexity: require('@/assets/logos/perplexity.png'),
  ridi_select: require('@/assets/logos/ridi_select.png'),
  spotify: require('@/assets/logos/spotify.png'),
  tving: require('@/assets/logos/tving.png'),
  watcha: require('@/assets/logos/watcha.png'),
  wavve: require('@/assets/logos/wavve.png'),
  youtube_premium: require('@/assets/logos/youtube_premium.png'),
};

/** 서비스 키로 찾고, 없으면 이름으로 찾는다. 둘 다 없으면 null (첫 글자로 대신 그린다). */
export function logoFor(serviceKey: string | null | undefined, name: string): number | null {
  const key = serviceKey ?? findService(name)?.key;
  return (key && LOGOS[key]) || null;
}
