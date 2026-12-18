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
  try {
    await generateWebAppIcons(process.cwd(), false);
  } catch (err) {
    console.warn('⚠️ [next.config] Generazione icone web saltata:', err?.message || err);
  }
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    eslint: {
      ignoreDuringBuilds: true,
    },
    typescript: {
      ignoreBuildErrors: true,
    },
    ...(isMobileBuild
      ? { output: 'export', trailingSlash: true }
      : isStandaloneBuild
        ? { output: 'standalone' }
        : {}),
    ...(!isMobileBuild
      ? {
          experimental: {
            cpus: 1,
            workerThreads: false,
            optimizePackageImports: ['lucide-react'],
            serverComponentsExternalPackages: ['better-sqlite3', 'pdf-parse', 'sharp'],
            serverActions: {
              bodySizeLimit: '50mb',
              allowedOrigins: ['*.run.app', 'localhost:3000', '127.0.0.1:3000'],
            },
          },
        }
      : {}),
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
