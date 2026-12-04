import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

const isMobileBuild = process.env.BUILD_TARGET === 'mobile';
const isStandaloneBuild = process.env.BUILD_STANDALONE === 'true';

export default function nextConfig(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    ...(isMobileBuild
      ? { output: 'export' as const, trailingSlash: true }
      : isStandaloneBuild
        ? { output: 'standalone' as const }
        : {}),
    ...(!isMobileBuild
      ? {
          serverExternalPackages: ['better-sqlite3', 'pdf-parse'],
          experimental: {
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
