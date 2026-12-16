/** Restore fork-owned package metadata and documentation exclusions after merging an upstream release. */

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url))
const target = process.argv[2]
if (target === undefined || target === '') {
  throw new Error('usage: node scripts/sync-fork-manifests.mjs <upstream-commit>')
}

/** Read one manifest from the upstream commit rather than from conflict-resolved files. */
function readUpstreamManifest(path) {
  return JSON.parse(execFileSync('git', ['show', `${target}:${path}`], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  }))
}

/** Replace a manifest only when its canonical serialization changed. */
function writeManifest(path, manifest) {
  writeFileSync(join(repositoryRoot, path), `${JSON.stringify(manifest, undefined, 2)}\n`)
}

const rootManifest = readUpstreamManifest('package.json')
rootManifest.scripts = {
  ...rootManifest.scripts,
  ...(rootManifest.scripts['package:desktop:linux:x64'] === undefined
    ? { 'package:desktop:linux:x64': 'pnpm --filter @deepseek-ai/dsh-desktop run package:linux:x64' }
    : {}),
  'package:desktop:linux:arm64': 'pnpm --filter @deepseek-ai/dsh-desktop run package:linux:arm64',
  'test:linux': 'vitest run apps/desktop/tests/desktop-build-paths.spec.ts apps/desktop/tests/linux-packaging.spec.ts apps/desktop/tests/update-coordinator.spec.ts',
}
writeManifest('package.json', rootManifest)

const desktopManifest = readUpstreamManifest('apps/desktop/package.json')
desktopManifest.desktopName = 'dsh-desktop.desktop'
desktopManifest.homepage = 'https://github.com/butterpurse-dot/deepseek-harness-linux'
desktopManifest.scripts = {
  ...desktopManifest.scripts,
  'package:linux:arm64': 'tsx scripts/package-target.ts linux-arm64',
}
writeManifest('apps/desktop/package.json', desktopManifest)

const pairingManifest = readUpstreamManifest('scripts/translation-pairing.manifest.json')
pairingManifest.excluded = [...new Set([...(pairingManifest.excluded ?? []), 'docs/RELEASE_NOTES.md'])]
writeManifest('scripts/translation-pairing.manifest.json', pairingManifest)
