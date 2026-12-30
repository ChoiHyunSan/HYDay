const fs = require('node:fs');
const path = require('node:path');
const withAndroidReleaseSigning = require('./plugins/withAndroidReleaseSigning');
const withFoldableSupport = require('./plugins/withFoldableSupport');
const withHydayWidgets = require('./plugins/withHydayWidgets');

function computeAndroidVersionCode(version, override) {
  if (override !== undefined && override !== '') {
    const parsed = Number(override);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
    throw new Error(`Invalid ANDROID_VERSION_CODE: "${override}"`);
  }

  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version || '1.0.0'));
  if (!match) return 1;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  return major * 1_000_000 + minor * 1_000 + patch;
}

const appConfig = ({ config }) => {
  const versionCode = computeAndroidVersionCode(config.version, process.env.ANDROID_VERSION_CODE);
  const existingPlugins = Array.isArray(config.plugins) ? config.plugins : [];
  const plugins = [...existingPlugins];
  if (!plugins.includes(withAndroidReleaseSigning)) {
    plugins.push(withAndroidReleaseSigning);
  }
  if (!plugins.includes(withHydayWidgets)) {
    plugins.push(withHydayWidgets);
  }
  if (!plugins.includes(withFoldableSupport)) {
    plugins.push(withFoldableSupport);
  }

  const isDemoVariant = process.env.EXPO_PUBLIC_APP_VARIANT === 'demo';
  const iosUrlScheme =
    process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME ||
    (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
      ? `com.googleusercontent.apps.${process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.replace(/\.apps\.googleusercontent\.com$/, '')}`
      : '');
  if (!isDemoVariant && iosUrlScheme.startsWith('com.googleusercontent.apps.')) {
    const hasGooglePlugin = plugins.some(
      (entry) => entry === '@react-native-google-signin/google-signin' || (Array.isArray(entry) && entry[0] === '@react-native-google-signin/google-signin'),
    );
    if (!hasGooglePlugin) {
      plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
    }
  }

  const googleServicesCandidate = process.env.ANDROID_GOOGLE_SERVICES_FILE || './google-services.json';
  const resolvedGoogleServices = path.resolve(__dirname, googleServicesCandidate);
  const googleServicesFile = !isDemoVariant && fs.existsSync(resolvedGoogleServices) ? googleServicesCandidate : undefined;

  const baseConfig = {
    ...config,
    android: {
      ...config.android,
      versionCode,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
    plugins,
  };

  if (!isDemoVariant) {
    return baseConfig;
  }

  const identifier = 'app.daytwo.mobile.demo';
  return {
    ...baseConfig,
    name: `${config.name} 데모`,
    scheme: 'hyday-demo',
    android: { ...baseConfig.android, package: identifier },
    ios: { ...baseConfig.ios, bundleIdentifier: identifier },
  };
};

appConfig.computeAndroidVersionCode = computeAndroidVersionCode;
module.exports = appConfig;
