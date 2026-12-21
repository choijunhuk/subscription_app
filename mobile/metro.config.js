const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
// 저장소 루트의 backend/ 폴더를 Metro가 감시·번들하도록 추가한다.
// backend/src의 파서·날짜·집계 모듈을 앱에서 그대로 import하기 위해서다.
const backendRoot = path.resolve(projectRoot, '..', 'backend');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [...(config.watchFolders ?? []), backendRoot];

module.exports = config;
