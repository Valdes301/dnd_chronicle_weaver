import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const SOURCE_ICON_REL = path.join('src', 'assets', 'images', 'app_icon_emblem_1796669334502.jpg');
const BG_HEX = '#090B10';
const BG_RGB = { r: 9, g: 11, b: 16, alpha: 1 };

async function loadSharp() {
  const mod = await import('sharp');
  return mod.default || mod;
}

function getSourcePath(rootDir) {
  return path.join(rootDir, SOURCE_ICON_REL);
}

function isNewerThan(targetPath, sourcePath) {
  if (!fs.existsSync(targetPath)) return false;
  try {
    return fs.statSync(targetPath).mtimeMs >= fs.statSync(sourcePath).mtimeMs;
  } catch {
    return false;
  }
}

export async function generateWebAppIcons(rootDir = process.cwd(), force = false) {
  const srcPath = getSourcePath(rootDir);
  if (!fs.existsSync(srcPath)) {
    console.warn(`⚠️ [App Icons] Sorgente icona non trovata: ${srcPath}`);
    return false;
  }

  const publicDir = path.join(rootDir, 'public');
  fs.mkdirSync(publicDir, { recursive: true });

  const targets = [
    path.join(publicDir, 'app-icon.png'),
    path.join(publicDir, 'pwa-192x192.png'),
    path.join(publicDir, 'pwa-512x512.png'),
    path.join(publicDir, 'pwa-maskable-512x512.png'),
    path.join(publicDir, 'apple-touch-icon.png'),
    path.join(publicDir, 'favicon-32x32.png'),
  ];

  if (!force && targets.every((t) => isNewerThan(t, srcPath))) {
    return true;
  }

  const sharp = await loadSharp();

  await sharp(srcPath)
    .resize(512, 512, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'app-icon.png'));

  await sharp(srcPath)
    .resize(512, 512, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'pwa-512x512.png'));

  await sharp(srcPath)
    .resize(192, 192, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'pwa-192x192.png'));

  // Maskable icon with safe-zone padding (~14% around all sides)
  const maskInner = await sharp(srcPath)
    .resize(380, 380, { fit: 'cover' })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: BG_RGB,
    },
  })
    .composite([{ input: maskInner, gravity: 'center' }])
    .png()
    .toFile(path.join(publicDir, 'pwa-maskable-512x512.png'));

  await sharp(srcPath)
    .resize(180, 180, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));

  await sharp(srcPath)
    .resize(32, 32, { fit: 'cover' })
    .png()
    .toFile(path.join(publicDir, 'favicon-32x32.png'));

  console.log('✅ [App Icons] Icone Web/PWA generate in public/.');
  return true;
}

export async function generateAndroidAppIcons(rootDir = process.cwd()) {
  const srcPath = getSourcePath(rootDir);
  const resDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
  if (!fs.existsSync(srcPath) || !fs.existsSync(resDir)) {
    return false;
  }

  const sharp = await loadSharp();

  const legacySizes = [
    { dir: 'mipmap-mdpi', size: 48, fgSize: 108 },
    { dir: 'mipmap-hdpi', size: 72, fgSize: 162 },
    { dir: 'mipmap-xhdpi', size: 96, fgSize: 216 },
    { dir: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
    { dir: 'mipmap-xxxhdpi', size: 192, fgSize: 432 },
  ];

  for (const { dir, size, fgSize } of legacySizes) {
    const outDir = path.join(resDir, dir);
    fs.mkdirSync(outDir, { recursive: true });

    // 1. Legacy launcher icon (rounded square mask)
    const radius = Math.max(4, Math.round(size * 0.22));
    const roundedMask = Buffer.from(
      `<svg width="${size}" height="${size}"><rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`
    );
    await sharp(srcPath)
      .resize(size, size, { fit: 'cover' })
      .composite([{ input: roundedMask, blend: 'dest-in' }])
      .png()
      .toFile(path.join(outDir, 'ic_launcher.png'));

    // 2. Legacy round launcher icon (circle mask)
    const r = size / 2;
    const circleMask = Buffer.from(
      `<svg width="${size}" height="${size}"><circle cx="${r}" cy="${r}" r="${r}" fill="#fff"/></svg>`
    );
    await sharp(srcPath)
      .resize(size, size, { fit: 'cover' })
      .composite([{ input: circleMask, blend: 'dest-in' }])
      .png()
      .toFile(path.join(outDir, 'ic_launcher_round.png'));

    // 3. Adaptive foreground (safe-zone padded inside 108dp canvas on #090B10)
    const innerSize = Math.round(fgSize * 0.74);
    const fgInner = await sharp(srcPath)
      .resize(innerSize, innerSize, { fit: 'cover' })
      .png()
      .toBuffer();

    await sharp({
      create: {
        width: fgSize,
        height: fgSize,
        channels: 4,
        background: BG_RGB,
      },
    })
      .composite([{ input: fgInner, gravity: 'center' }])
      .png()
      .toFile(path.join(outDir, 'ic_launcher_foreground.png'));
  }

  // Adaptive background color resource
  const valuesDir = path.join(resDir, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG_HEX}</color>\n</resources>\n`,
    'utf-8'
  );

  // Adaptive icon descriptors (Android 8+)
  const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`;
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf-8');
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf-8');

  console.log('✅ [App Icons] Icone launcher Android adaptive & legacy generate in android/app/src/main/res/.');
  return true;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  Promise.all([generateWebAppIcons(process.cwd(), true), generateAndroidAppIcons(process.cwd())]).catch(
    (err) => {
      console.error('❌ [App Icons] Errore generazione icone:', err);
      process.exit(1);
    }
  );
}
