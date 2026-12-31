// Capacitor configuration for packaging FreeProperty.in as an Android app.
// Run `npm install @capacitor/core @capacitor/cli @capacitor/android` locally to build APK/AAB.
const config = {
  appId: 'in.freeproperty.app',
  appName: 'FreeProperty.in',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
