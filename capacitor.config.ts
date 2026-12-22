import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ae.saaed.smartparking',
  appName: 'SAAED Smart Parking',
  webDir: 'dist-mobile',
  ios: {
    contentInset: 'automatic',
    scheme: 'SaaedParking',
    allowsLinkPreview: false,
    scrollEnabled: true,
    preferredContentMode: 'mobile',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#EEF4FA',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: false,
  },
};

export default config;
