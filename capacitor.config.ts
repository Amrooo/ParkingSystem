import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ae.saaed.parkpay',
  appName: 'ParkPay UAE',
  webDir: 'dist-mobile',
  ios: {
    contentInset: 'automatic',
    scheme: 'ParkPay',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#F6F9FC',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
};

export default config;
