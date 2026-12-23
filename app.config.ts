import type { ExpoConfig, ConfigContext } from 'expo/config';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { existsSync } = require('fs') as { existsSync: (p: string) => boolean };

// Each GitHub build passes its run number, so every APK has a higher version code than the last
// (Android only installs an update over the old app when the version code goes up).
export default ({ config }: ConfigContext): ExpoConfig => {
  const build = Number(process.env.BUILD_NUMBER ?? 1);
  return {
    ...(config as ExpoConfig),
    version: `1.0.${build}`,
    android: {
      ...config.android,
      versionCode: build,
      // Firebase file for phone notifications (added once Firebase is set up).
      ...(existsSync('./google-services.json') ? { googleServicesFile: './google-services.json' } : {}),
    },
  };
};
