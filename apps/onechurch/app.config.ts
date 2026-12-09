import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: 'OneChurch', slug: 'onechurch', owner: 'wcastro8s-team', version: '2.10.0', scheme: 'onechurch',
  orientation: 'portrait', userInterfaceStyle: 'light',
  icon: './assets/onechurch-icon.png',
  ios: { supportsTablet: true, bundleIdentifier: 'br.org.onechurch.app', buildNumber: '15' },
  android: { package: 'br.org.onechurch.app', versionCode: 15, ...(process.env.GOOGLE_SERVICES_FILE?{googleServicesFile:process.env.GOOGLE_SERVICES_FILE}:{}), adaptiveIcon: { foregroundImage: './assets/onechurch-adaptive-icon.png', backgroundColor: '#ffffff' } },
  web: { bundler: 'metro', output: 'single', name: 'OneChurch', favicon: './assets/onechurch-icon.png' },
  plugins: [['expo-image-picker', { photosPermission: 'Selecione fotos e assinaturas para os cadastros da igreja.', cameraPermission: false, microphonePermission: false }], 'expo-sharing', ['expo-notifications',{defaultChannel:'agenda'}], './plugins/with-short-cmake-paths.cjs'],
  extra: { eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || '019f2fc1-5e69-4295-b8fd-d1e9e181c8f3' } },
};
export default config;
