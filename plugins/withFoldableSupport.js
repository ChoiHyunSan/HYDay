const { AndroidConfig, withAndroidManifest } = require('@expo/config-plugins');

const REQUIRED_CONFIG_CHANGES = [
  'keyboard',
  'keyboardHidden',
  'orientation',
  'screenSize',
  'screenLayout',
  'uiMode',
  'smallestScreenSize',
  'density',
];

function mergeConfigChanges(existing) {
  const parts = String(existing || '')
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean);
  for (const required of REQUIRED_CONFIG_CHANGES) {
    if (!parts.includes(required)) {
      parts.push(required);
    }
  }
  return parts.join('|');
}

function applyFoldableManifest(androidManifest) {
  const mainApp = AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);
  mainApp.$ = mainApp.$ || {};
  mainApp.$['android:resizeableActivity'] = 'true';

  AndroidConfig.Manifest.addMetaDataItemToMainApplication(
    mainApp,
    'android.max_aspect',
    '2.5',
  );
  AndroidConfig.Manifest.addMetaDataItemToMainApplication(
    mainApp,
    'com.samsung.android.multidisplay.keep_process_alive',
    'true',
  );

  const mainActivity = AndroidConfig.Manifest.getMainActivity(androidManifest);
  if (mainActivity) {
    mainActivity.$ = mainActivity.$ || {};
    mainActivity.$['android:resizeableActivity'] = 'true';
    mainActivity.$['android:configChanges'] = mergeConfigChanges(mainActivity.$['android:configChanges']);
  }

  return androidManifest;
}

const withFoldableSupport = (config) =>
  withAndroidManifest(config, (mod) => {
    mod.modResults = applyFoldableManifest(mod.modResults);
    return mod;
  });

withFoldableSupport.mergeConfigChanges = mergeConfigChanges;
withFoldableSupport.applyFoldableManifest = applyFoldableManifest;
module.exports = withFoldableSupport;
