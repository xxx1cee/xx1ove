import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.xx1ove.xiaoxiaoshouzhang',
  appName: '小小手账',
  webDir: 'dist',
  android: {
    backgroundColor: '#FCF5E8',
  },
  ios: {
    backgroundColor: '#FCF5E8',
    contentInset: 'never',
    allowsLinkPreview: false,
  },
};

export default config;
