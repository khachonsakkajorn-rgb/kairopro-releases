import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mrkajorn.kairopro',
  appName: 'KairoPro',
  webDir: 'dist',
  // Standalone bundled mode: runs 100% self-contained inside the mobile app
  // (no Mac server or external backend required, ready for App Store & Play Store).
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
    backgroundColor: '#F6F8FB',
  },
  android: {
    backgroundColor: '#F6F8FB',
    allowMixedContent: false,
  },
};

export default config;
