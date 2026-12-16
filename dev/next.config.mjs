import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withPayload } from '@payloadcms/next/withPayload'

const dirname = path.dirname(fileURLToPath(import.meta.url))

/** Package root (plugin `src/` lives one level up). */
const packageRoot = path.resolve(dirname, '..')

/** Maps the published package name to local `src/` while developing. */
const packageAliases = {
  '@clearlyinnovative/payload-plugin-document-password': path.join(
    packageRoot,
    'src/index.ts',
  ),
  '@clearlyinnovative/payload-plugin-document-password/client': path.join(
    packageRoot,
    'src/client/index.ts',
  ),
  '@clearlyinnovative/payload-plugin-document-password/next': path.join(
    packageRoot,
    'src/next/index.ts',
  ),
  '@clearlyinnovative/payload-plugin-document-password/admin': path.join(
    packageRoot,
    'src/admin/index.ts',
  ),
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep tracing rooted on this package (parent lockfiles confuse Next otherwise).
  outputFileTracingRoot: packageRoot,
  // Webpack (not Turbopack): NodeNext `.js` imports need extensionAlias to hit `.ts` sources.
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    webpackConfig.resolve.alias = {
      ...(webpackConfig.resolve.alias ?? {}),
      ...packageAliases,
    }

    return webpackConfig
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
