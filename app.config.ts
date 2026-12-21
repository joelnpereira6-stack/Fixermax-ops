import type { ExpoConfig, ConfigContext } from 'expo/config';

// Each GitHub build passes its run number, so every APK has a higher version code than the last
// (Android only installs an update over the old app when the version code goes up).
export default ({ config }: ConfigContext): ExpoConfig => {
  const build = Number(process.env.BUILD_NUMBER ?? 1);
  return {
    ...(config as ExpoConfig),
    version: `1.0.${build}`,
    android: { ...config.android, versionCode: build },
  };
};
