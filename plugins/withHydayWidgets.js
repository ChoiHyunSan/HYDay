const fs = require('node:fs');
const path = require('node:path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withEntitlementsPlist,
} = require('@expo/config-plugins');

const WIDGET_SCHEME_META_KEY = 'HYDAY_WIDGET_SCHEME';
const DEFAULT_IOS_APP_GROUP = 'group.app.daytwo.mobile.widgets';

function resolveScheme(config) {
  if (typeof config.scheme === 'string' && config.scheme.trim()) {
    return config.scheme.trim();
  }
  if (Array.isArray(config.scheme) && typeof config.scheme[0] === 'string' && config.scheme[0].trim()) {
    return config.scheme[0].trim();
  }
  return 'hyday';
}

function copyWidgetAssets(projectRoot, androidPlatformRoot) {
  const targetBase = path.join(androidPlatformRoot, 'app', 'src', 'main', 'assets', 'hyday_widgets');
  const stickersTarget = path.join(targetBase, 'stickers');

  fs.mkdirSync(stickersTarget, { recursive: true });

  // Note: GiyeonLonglong TTF fonts are already bundled by Metro into res/raw/ and reused
  // directly by WidgetAssets.kt to avoid duplicating ~15 MB inside the APK.
  const stickersDir = path.join(projectRoot, 'assets', 'stickers');
  if (fs.existsSync(stickersDir)) {
    for (const entry of fs.readdirSync(stickersDir)) {
      if (entry.toLowerCase().endsWith('.png')) {
        fs.copyFileSync(path.join(stickersDir, entry), path.join(stickersTarget, entry));
      }
    }
  }
}

const withHydayWidgets = (config, options = {}) => {
  const scheme = resolveScheme(config);
  const enableIosAppGroup =
    Boolean(options.enableIosAppGroup) || process.env.EXPO_ENABLE_IOS_WIDGET_APP_GROUP === '1';

  config = withAndroidManifest(config, (mod) => {
    const mainApp = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      mainApp,
      WIDGET_SCHEME_META_KEY,
      scheme,
    );
    return mod;
  });

  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      copyWidgetAssets(mod.modRequest.projectRoot, mod.modRequest.platformProjectRoot);
      return mod;
    },
  ]);

  if (enableIosAppGroup) {
    const bundleId = config.ios?.bundleIdentifier || 'app.daytwo.mobile';
    const appGroup = options.iosAppGroup || `group.${bundleId}.widgets` || DEFAULT_IOS_APP_GROUP;
    config = withEntitlementsPlist(config, (mod) => {
      const existing = Array.isArray(mod.modResults['com.apple.security.application-groups'])
        ? mod.modResults['com.apple.security.application-groups']
        : [];
      if (!existing.includes(appGroup)) {
        mod.modResults['com.apple.security.application-groups'] = [...existing, appGroup];
      }
      return mod;
    });
  }

  return config;
};

withHydayWidgets.copyWidgetAssets = copyWidgetAssets;
withHydayWidgets.resolveScheme = resolveScheme;
withHydayWidgets.WIDGET_SCHEME_META_KEY = WIDGET_SCHEME_META_KEY;

module.exports = withHydayWidgets;
