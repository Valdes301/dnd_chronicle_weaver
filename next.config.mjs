import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

const isMobileBuild = process.env.BUILD_TARGET === 'mobile';
const isStandaloneBuild = process.env.BUILD_STANDALONE === 'true';

/** @type {import('next').NextConfig} */
export default function nextConfig(phase) {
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
            serverComponentsExternalPackages: ['better-sqlite3', 'pdf-parse'],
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
