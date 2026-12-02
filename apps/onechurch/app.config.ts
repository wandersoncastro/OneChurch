import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: 'OneChurch', slug: 'onechurch', version: '2.0.0', scheme: 'onechurch',
  orientation: 'portrait', userInterfaceStyle: 'light',
  icon: './assets/logo.png',
  ios: { supportsTablet: true, bundleIdentifier: 'br.org.onechurch.app' },
  android: { package: 'br.org.onechurch.app' },
  web: { bundler: 'metro', output: 'single', name: 'OneChurch', favicon: './assets/onechurch-brand.png' },
  plugins: [['expo-image-picker', { photosPermission: 'Selecione fotos e assinaturas para os cadastros da igreja.', cameraPermission: false, microphonePermission: false }], 'expo-sharing', './plugins/with-short-cmake-paths.cjs'],
  ...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID ? { extra: { eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID } } } : {}),
};
export default config;
