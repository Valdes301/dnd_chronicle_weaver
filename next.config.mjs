import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';
import { generateWebAppIcons } from './scripts/generate-app-icons.mjs';

const isMobileBuild = process.env.BUILD_TARGET === 'mobile';
const isStandaloneBuild = process.env.BUILD_STANDALONE === 'true';

/** @type {import('next').NextConfig} */
export default async function nextConfig(phase) {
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
    ...(isMobileBuild
      ? { output: 'export', trailingSlash: true }
      : isStandaloneBuild
        ? { output: 'standalone' }
        : {}),
    ...(!isMobileBuild
      ? {
          experimental: {
            ...(isStandaloneBuild ? { cpus: 1, workerThreads: false } : {}),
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
