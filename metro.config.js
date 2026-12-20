// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The web app's database is sql.js (src/db/openAppDb.web.ts), which loads its SQLite engine from a
// .wasm file imported as an asset. No special headers are needed (unlike expo-sqlite on the web).
config.resolver.assetExts.push('wasm');

module.exports = config;
