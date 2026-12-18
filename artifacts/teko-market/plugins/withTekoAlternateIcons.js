const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod, withInfoPlist } = require('expo/config-plugins');
const sharp = require('sharp');

const ICONS = [
  { id: 'classic-green', title: 'Teko Market', alias: 'TekoLauncherClassicGreen' },
  { id: 'black', title: 'Teko Market', alias: 'TekoLauncherBlack' },
  { id: 'white', title: 'Teko Market', alias: 'TekoLauncherWhite' },
  { id: 'special', title: 'Teko Market', alias: 'TekoLauncherSpecial' },
  { id: 'promotional', title: 'Teko Market', alias: 'TekoLauncherPromotional' },
];
const ANDROID_DENSITIES = [
  ['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192],
];
const IOS_ICON_SIZES = [
  { idiom: 'iphone', size: 20, scales: [2, 3] },
  { idiom: 'iphone', size: 29, scales: [2, 3] },
  { idiom: 'iphone', size: 40, scales: [2, 3] },
  { idiom: 'iphone', size: 60, scales: [2, 3] },
  { idiom: 'ipad', size: 20, scales: [1, 2] },
  { idiom: 'ipad', size: 29, scales: [1, 2] },
  { idiom: 'ipad', size: 40, scales: [1, 2] },
  { idiom: 'ipad', size: 76, scales: [1, 2] },
  { idiom: 'ipad', size: 83.5, scales: [2] },
];

function sourceForIcon(projectRoot, iconId) {
  if (iconId === 'classic-green') return path.join(projectRoot, 'assets', 'icon.png');
  return path.join(projectRoot, 'assets', 'app-icons', 'variants', `${iconId}.png`);
}

async function collectIconSources(projectRoot) {
  const found = [];
  for (const icon of ICONS) {
    const file = sourceForIcon(projectRoot, icon.id);
    try {
      await fs.access(file);
      const metadata = await sharp(file).metadata();
      if (metadata.format !== 'png' || !metadata.width || !metadata.height
        || metadata.width !== metadata.height || metadata.width < 1024) {
        throw new Error(`TEKO icon ${icon.id} must be a square PNG at least 1024 × 1024: ${file}`);
      }
      found.push({ ...icon, file });
    } catch (error) {
      if (error.code === 'ENOENT' && icon.id !== 'classic-green') continue;
      throw error;
    }
  }
  if (!found.some(({ id }) => id === 'classic-green')) {
    throw new Error('The existing TEKO default icon assets/icon.png is required.');
  }
  return found;
}

function escapeXml(value) {
  return String(value).replace(/[<>&'"]/g, (character) => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;',
  })[character]);
}

async function writeAndroidIconResources(projectRoot, platformProjectRoot) {
  const icons = await collectIconSources(projectRoot);
  const resourceRoot = path.join(platformProjectRoot, 'app', 'src', 'main', 'res');
  for (const icon of icons) {
    for (const [density, size] of ANDROID_DENSITIES) {
      const folder = path.join(resourceRoot, `mipmap-${density}`);
      await fs.mkdir(folder, { recursive: true });
      await sharp(icon.file).resize(size, size, { fit: 'cover' })
        .png().toFile(path.join(folder, `teko_launcher_${icon.id.replace(/-/g, '_')}.png`));
    }
  }
  const ids = icons.map(({ id }) => `<item>${escapeXml(id)}</item>`).join('');
  const values = path.join(resourceRoot, 'values');
  await fs.mkdir(values, { recursive: true });
  await fs.writeFile(path.join(values, 'teko_app_icons.xml'),
    `<?xml version="1.0" encoding="utf-8"?><resources><string-array name="teko_app_icon_ids">${ids}</string-array></resources>\n`);
}

function removeLauncherIntentFilters(activity) {
  const filters = activity['intent-filter'] || [];
  activity['intent-filter'] = filters.filter((filter) => {
    const actions = filter.action || [];
    const categories = filter.category || [];
    const hasMain = actions.some((entry) => entry.$?.['android:name'] === 'android.intent.action.MAIN');
    const hasLauncher = categories.some((entry) => entry.$?.['android:name'] === 'android.intent.category.LAUNCHER');
    return !(hasMain && hasLauncher);
  });
  if (!activity['intent-filter'].length) delete activity['intent-filter'];
}

function addAndroidAliases(config, icons) {
  return withAndroidManifest(config, (mod) => {
    const availableIcons = icons.filter((icon) => icon.id === 'classic-green'
      || fsSync.existsSync(sourceForIcon(mod.modRequest.projectRoot, icon.id)));
    const application = mod.modResults.manifest.application?.[0];
    if (!application) throw new Error('TEKO Android manifest has no application element.');
    const activities = application.activity || [];
    const mainActivity = activities.find((activity) =>
      /(^|\.)MainActivity$/.test(activity.$?.['android:name'] || ''));
    if (!mainActivity) throw new Error('TEKO Android MainActivity was not found.');
    removeLauncherIntentFilters(mainActivity);
    const existingAliases = application['activity-alias'] || [];
    const managedNames = new Set(ICONS.map(({ alias }) => `.${alias}`));
    application['activity-alias'] = existingAliases.filter((alias) => !managedNames.has(alias.$?.['android:name']));
    const activityName = mainActivity.$['android:name'];
    application['activity-alias'].push(...availableIcons.map((icon) => ({
      $: {
        'android:name': `.${icon.alias}`,
        'android:targetActivity': activityName,
        'android:icon': `@mipmap/teko_launcher_${icon.id.replace(/-/g, '_')}`,
        'android:label': icon.title,
        'android:enabled': icon.id === 'classic-green' ? 'true' : 'false',
        'android:exported': 'true',
      },
      'intent-filter': [{
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
      }],
    })));
    return mod;
  });
}

function addIosAlternateIcons(config, icons) {
  config = withInfoPlist(config, (mod) => {
    const alternateIcons = Object.fromEntries(
      icons.filter(({ id }) => id !== 'classic-green'
        && fsSync.existsSync(sourceForIcon(mod.modRequest.projectRoot, id))).map(({ id }) => [id, {
        CFBundleIconFiles: [`teko-${id}`],
        UIPrerenderedIcon: false,
      }]),
    );
    const iphone = mod.modResults.CFBundleIcons || {};
    iphone.CFBundleAlternateIcons = alternateIcons;
    mod.modResults.CFBundleIcons = iphone;
    const ipad = mod.modResults['CFBundleIcons~ipad'] || {};
    ipad.CFBundleAlternateIcons = alternateIcons;
    mod.modResults['CFBundleIcons~ipad'] = ipad;
    return mod;
  });
  return withDangerousMod(config, ['ios', async (mod) => {
    const icons = await collectIconSources(mod.modRequest.projectRoot);
    const iosRoot = mod.modRequest.platformProjectRoot;
    const projectFiles = await fs.readdir(iosRoot, { withFileTypes: true });
    let catalogRoot = null;
    for (const entry of projectFiles) {
      if (!entry.isDirectory() || entry.name === 'Pods' || entry.name === 'build') continue;
      const candidate = path.join(iosRoot, entry.name, 'Images.xcassets');
      try {
        await fs.access(candidate);
        catalogRoot = candidate;
        break;
      } catch {}
    }
    if (!catalogRoot) throw new Error('TEKO iOS Images.xcassets directory was not found.');
    for (const icon of icons.filter(({ id }) => id !== 'classic-green')) {
      const assetName = `teko-${icon.id}`;
      const iconSet = path.join(catalogRoot, `${assetName}.appiconset`);
      await fs.mkdir(iconSet, { recursive: true });
      const images = [];
      for (const item of IOS_ICON_SIZES) {
        for (const scale of item.scales) {
          const pixelSize = Math.round(item.size * scale);
          const filename = `${item.idiom}-${String(item.size).replace('.', '_')}@${scale}x.png`;
          await sharp(icon.file).resize(pixelSize, pixelSize, { fit: 'cover' })
            .png().toFile(path.join(iconSet, filename));
          images.push({
            idiom: item.idiom,
            size: `${item.size}x${item.size}`,
            scale: `${scale}x`,
            filename,
          });
        }
      }
      const marketingFile = 'ios-marketing-1024.png';
      await sharp(icon.file).resize(1024, 1024, { fit: 'cover' })
        .png().toFile(path.join(iconSet, marketingFile));
      images.push({ idiom: 'ios-marketing', size: '1024x1024', filename: marketingFile });
      await fs.writeFile(path.join(iconSet, 'Contents.json'), JSON.stringify({
        images,
        info: { version: 1, author: 'xcode' },
      }, null, 2));
    }
    return mod;
  }]);
}

module.exports = function withTekoAlternateIcons(config) {
  config = addAndroidAliases(config, ICONS);
  config = withDangerousMod(config, ['android', async (mod) => {
    await writeAndroidIconResources(mod.modRequest.projectRoot, mod.modRequest.platformProjectRoot);
    return mod;
  }]);
  return addIosAlternateIcons(config, ICONS);
};

