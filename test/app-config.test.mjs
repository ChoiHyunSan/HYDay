import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const appJson = require('../app.json');
const appConfig = require('../app.config.js');
const withAndroidReleaseSigning = require('../plugins/withAndroidReleaseSigning.js');

test('computeAndroidVersionCode maps semver to monotonic positive integers and supports overrides', () => {
  assert.equal(appConfig.computeAndroidVersionCode('1.0.0'), 1_000_000);
  assert.equal(appConfig.computeAndroidVersionCode('1.0.1'), 1_000_001);
  assert.equal(appConfig.computeAndroidVersionCode('1.2.3'), 1_002_003);
  assert.equal(appConfig.computeAndroidVersionCode('2.10.45'), 2_010_045);
  assert.equal(appConfig.computeAndroidVersionCode('1.0.0', '42'), 42);
  assert.throws(() => appConfig.computeAndroidVersionCode('1.0.0', '0'), /Invalid ANDROID_VERSION_CODE/);
  assert.throws(() => appConfig.computeAndroidVersionCode('1.0.0', 'abc'), /Invalid ANDROID_VERSION_CODE/);
});

test('app.config.js builds distinct production and demo Android configs with versionCode and signing plugin', () => {
  const prevVariant = process.env.EXPO_PUBLIC_APP_VARIANT;
  const prevCode = process.env.ANDROID_VERSION_CODE;
  const prevGoogle = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  try {
    delete process.env.EXPO_PUBLIC_APP_VARIANT;
    delete process.env.ANDROID_VERSION_CODE;
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = '123-abc.apps.googleusercontent.com';

    const prod = appConfig({ config: { ...appJson.expo, version: '1.2.3' } });
    assert.equal(prod.name, '하이데이');
    assert.equal(prod.scheme, 'hyday');
    assert.equal(prod.icon, './assets/icon.png');
    assert.equal(prod.android.package, 'app.daytwo.mobile');
    assert.equal(prod.android.adaptiveIcon.foregroundImage, './assets/icon.png');
    assert.equal(prod.android.adaptiveIcon.backgroundColor, '#FFFFFF');
    assert.equal(prod.web.favicon, './assets/favicon.png');
    assert.equal(prod.android.versionCode, 1_002_003);
    assert.ok(prod.plugins.includes(withAndroidReleaseSigning));
    assert.ok(
      prod.plugins.some(
        (p) => Array.isArray(p) && p[0] === '@react-native-google-signin/google-signin' && p[1].iosUrlScheme === 'com.googleusercontent.apps.123-abc',
      ),
    );

    process.env.ANDROID_GOOGLE_SERVICES_FILE = './app.json';
    const prodWithFirebase = appConfig({ config: { ...appJson.expo, version: '1.2.3' } });
    assert.equal(prodWithFirebase.android.googleServicesFile, './app.json');
    process.env.ANDROID_GOOGLE_SERVICES_FILE = './non-existent-google-services.json';
    const prodWithoutFirebase = appConfig({ config: { ...appJson.expo, version: '1.2.3' } });
    assert.equal(prodWithoutFirebase.android.googleServicesFile, undefined);
    delete process.env.ANDROID_GOOGLE_SERVICES_FILE;

    process.env.EXPO_PUBLIC_APP_VARIANT = 'demo';
    const demo = appConfig({ config: { ...appJson.expo, version: '1.2.3' } });
    assert.equal(demo.name, '하이데이 데모');
    assert.equal(demo.scheme, 'hyday-demo');
    assert.equal(demo.android.package, 'app.daytwo.mobile.demo');
    assert.equal(demo.android.googleServicesFile, undefined);
    assert.equal(demo.android.versionCode, 1_002_003);
    assert.ok(demo.plugins.includes(withAndroidReleaseSigning));
    assert.equal(
      demo.plugins.some((p) => Array.isArray(p) && p[0] === '@react-native-google-signin/google-signin'),
      false,
    );
  } finally {
    if (prevVariant === undefined) delete process.env.EXPO_PUBLIC_APP_VARIANT;
    else process.env.EXPO_PUBLIC_APP_VARIANT = prevVariant;
    if (prevCode === undefined) delete process.env.ANDROID_VERSION_CODE;
    else process.env.ANDROID_VERSION_CODE = prevCode;
    if (prevGoogle === undefined) delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    else process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = prevGoogle;
  }
});

test('withAndroidReleaseSigning patches Expo app/build.gradle cleanly and idempotently', () => {
  const sampleGradle = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled false
        }
    }
}`;

  const patched = withAndroidReleaseSigning.applyReleaseSigningToAppBuildGradle(sampleGradle);
  assert.match(patched, /signingConfigs\s*\{[\s\S]*release\s*\{[\s\S]*DAYTWO_UPLOAD_STORE_FILE/);
  assert.match(
    patched,
    /buildTypes\s*\{[\s\S]*release\s*\{[\s\S]*project\.hasProperty\('DAYTWO_UPLOAD_STORE_FILE'\) \? signingConfigs\.release : signingConfigs\.debug/
  );
  // Debug buildType must keep signingConfigs.debug untouched
  assert.match(patched, /buildTypes\s*\{\s*debug\s*\{\s*signingConfig signingConfigs\.debug/);

  // Applying a second time produces identical output
  const patchedTwice = withAndroidReleaseSigning.applyReleaseSigningToAppBuildGradle(patched);
  assert.equal(patchedTwice, patched);
});
