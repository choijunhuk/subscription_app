// 서비스 키 → 브랜드 로고(simple-icons, CC0) 매핑을 src/lib/brand-icons.ts로 생성한다.
// 실행: npm run gen:icons
// 로고가 없는 서비스는 생성 파일에 들어가지 않고, 앱에서 브랜드 색 이니셜 타일로 대신 보여 준다.
const fs = require('fs');
const path = require('path');
const si = require('simple-icons');

// 백엔드 services.ts의 서비스 키 → simple-icons 이름
const MAP = {
  netflix: 'Netflix',
  apple_tv: 'Appletv',
  spotify: 'Spotify',
  apple_music: 'Applemusic',
  claude: 'Claude',
  cursor: 'Cursor',
  github: 'Github',
  perplexity: 'Perplexity',
  icloud: 'Icloud',
  google_one: 'Google',
  dropbox: 'Dropbox',
  notion: 'Notion',
  naver_plus: 'Naver',
  duolingo: 'Duolingo',
  apple: 'Apple',
  google_play: 'Googleplay',
  youtube_premium: 'Youtube',
};

const entries = [];
for (const [key, name] of Object.entries(MAP)) {
  const icon = si[`si${name}`];
  if (!icon) throw new Error(`simple-icons에 ${name} 로고가 없습니다 (${key})`);
  entries.push(
    `  ${key}: { title: ${JSON.stringify(icon.title)}, hex: '${icon.hex}', path: ${JSON.stringify(icon.path)} },`,
  );
}

const out = `// 자동 생성 파일. 직접 고치지 말고 scripts/gen-brand-icons.js를 다시 실행하세요.
// 출처: simple-icons (CC0). 로고 상표권은 각 회사에 있으며, 서비스 식별 용도로만 쓴다.
export type BrandIcon = { title: string; hex: string; path: string };

export const BRAND_ICONS: Record<string, BrandIcon> = {
${entries.join('\n')}
};

`;

const target = path.join(__dirname, '..', 'src', 'lib', 'brand-icons.ts');
fs.writeFileSync(target, out, 'utf8');
console.log(`wrote ${path.relative(process.cwd(), target)}: ${entries.length} logos`);
