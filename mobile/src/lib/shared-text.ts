import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';

/**
 * 다른 앱이 '공유'로 보낸 글자를 꺼내고 비운다. 없으면 null.
 * 웹과 Expo Go에서는 공유를 받을 수 없어 오류가 난다. 그때는 받은 것이 없는 것으로 본다.
 */
export function takeSharedText(): string | null {
  try {
    const text = getSharedPayloads().find((p) => p.shareType === 'text')?.value?.trim();
    if (!text) return null;
    clearSharedPayloads();
    return text;
  } catch {
    return null;
  }
}
