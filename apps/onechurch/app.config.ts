import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: 'OneChurch', slug: 'onechurch', version: '2.0.2', scheme: 'onechurch',
  orientation: 'portrait', userInterfaceStyle: 'light',
  icon: './assets/onechurch-icon.png',
  ios: { supportsTablet: true, bundleIdentifier: 'br.org.onechurch.app', buildNumber: '3' },
  android: { package: 'br.org.onechurch.app', versionCode: 3, adaptiveIcon: { foregroundImage: './assets/onechurch-adaptive-icon.png', backgroundColor: '#ffffff' } },
  web: { bundler: 'metro', output: 'single', name: 'OneChurch', favicon: './assets/onechurch-icon.png' },
  plugins: [['expo-image-picker', { photosPermission: 'Selecione fotos e assinaturas para os cadastros da igreja.', cameraPermission: false, microphonePermission: false }], 'expo-sharing', './plugins/with-short-cmake-paths.cjs'],
  ...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID ? { extra: { eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID } } } : {}),
};
export default config;
