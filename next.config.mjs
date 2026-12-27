import fs from 'node:fs';
import path from 'node:path';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';
import { generateWebAppIcons } from './scripts/generate-app-icons.mjs';

const isMobileBuild = process.env.BUILD_TARGET === 'mobile';
const isStandaloneBuild = process.env.BUILD_STANDALONE === 'true';

function cleanupStrayEmptyAppDir(rootDir) {
  try {
    const strayApp = path.join(rootDir, 'app');
    const strayApplet = path.join(strayApp, 'applet');
    if (!fs.existsSync(strayApp) || !fs.existsSync(strayApplet)) return;

    const pruneEmptyDirs = (dir) => {
      if (!fs.existsSync(dir)) return false;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          pruneEmptyDirs(path.join(dir, entry.name));
        }
      }
      if (fs.readdirSync(dir).length === 0) {
        fs.rmdirSync(dir);
        return true;
      }
      return false;
    };

    pruneEmptyDirs(strayApp);
  } catch (err) {
    console.warn('⚠️ [next.config] Pulizia directory app/applet saltata:', err?.message || err);
  }
}

/** @type {import('next').NextConfig} */
export default async function nextConfig(phase) {
  cleanupStrayEmptyAppDir(process.cwd());
  const isDevPhase = phase === PHASE_DEVELOPMENT_SERVER;
  const hasExistingAppIcon = fs.existsSync(path.join(process.cwd(), 'public', 'app-icon.png'));
  if (!isDevPhase || !hasExistingAppIcon) {
    try {
      await generateWebAppIcons(process.cwd(), false);
    } catch (err) {
      console.warn('⚠️ [next.config] Generazione icone web saltata:', err?.message || err);
    }
  }
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    eslint: {
      ignoreDuringBuilds: true,
    },
    typescript: {
      ignoreBuildErrors: true,
    },
    onDemandEntries: {
      maxInactiveAge: 120 * 1000,
      pagesBufferLength: 5,
    },
    ...(isMobileBuild
      ? { output: 'export', trailingSlash: true }
      : isStandaloneBuild
        ? { output: 'standalone' }
        : {}),
    ...(!isMobileBuild
      ? {
          experimental: {
            ...(!isDevPhase ? { cpus: 1, workerThreads: false } : {}),
            optimizePackageImports: ['lucide-react', 'framer-motion', 'date-fns'],
            serverComponentsExternalPackages: ['better-sqlite3', 'pdf-parse', 'sharp'],
            serverActions: {
              bodySizeLimit: '50mb',
              allowedOrigins: ['*.run.app', 'localhost:3000', '127.0.0.1:3000'],
            },
          },
        }
      : {}),
    webpack: (config, { dev }) => {
      config.parallelism = dev ? 24 : 4;
      if (dev) {
        config.devtool = 'eval';
        const existingIgnored = config.watchOptions?.ignored;
        const extraIgnored = [
          '**/node_modules/**',
          '**/.git/**',
          '**/.next/**',
          '**/.next-dev/**',
          '**/data/**',
          '**/android/**',
          '**/public/assets/**',
        ];
        if (Array.isArray(existingIgnored)) {
          config.watchOptions = {
            ...config.watchOptions,
            ignored: [...existingIgnored, ...extraIgnored],
          };
        } else {
          config.watchOptions = {
            ...config.watchOptions,
            ignored: extraIgnored,
          };
        }
      }
      return config;
    },
    images: {
      ...(isMobileBuild ? { unoptimized: true } : {}),
      remotePatterns: [
        {
          protocol: 'https',
          hostname: 'picsum.photos',
          port: '',
          pathname: '/**',
        },
      ],
    },
  };
}
