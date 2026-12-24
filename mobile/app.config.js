// 앱은 두 가지로 만든다. 테스트 버전(EXPO_PUBLIC_DEMO=1)은 서버 없이 샘플 데이터로 돈다.
// 이름과 앱 ID가 달라서 본 버전과 한 기기에 같이 설치할 수 있다.
module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_DEMO !== '1') return config;
  const id = `${config.ios.bundleIdentifier}.test`;
  return {
    ...config,
    name: `${config.name} 테스트`,
    scheme: `${config.scheme}-test`,
    ios: { ...config.ios, bundleIdentifier: id },
    android: { ...config.android, package: id },
  };
};
