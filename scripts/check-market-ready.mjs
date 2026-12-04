#!/usr/bin/env node
/**
 * Market-readiness gate: the checks `dsh-plugin-market-generator` performs before it will list a
 * package (npm/Git source, non-private, non-empty engines.dsh, reachable icon, bundle patch).
 *
 * 为什么要有它：市场条目不是手写的，是从已发布包**生成**的。生成器拒绝一个包时，用户看到的是
 * 「搜不到」，而构建、单测、装包全都不会红。这里把那些理由变成可跑的断言。
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const problems = []
const ok = []

function expect(condition, message) {
  if (condition) ok.push(message)
  else problems.push(message)
}

expect(typeof pkg.name === 'string' && /^(@[a-z0-9-]+\/)?[a-z0-9][a-z0-9._-]*$/.test(pkg.name), 'package name is a valid npm name: ' + pkg.name)
expect(/^\d+\.\d+\.\d+/.test(String(pkg.version)), 'version is semver: ' + pkg.version)
expect(pkg.private !== true, 'package is not private (generator skips private packages)')
expect(typeof pkg.description === 'string' && pkg.description.length > 0, 'description is present (market card)')
expect(Array.isArray(pkg.keywords) && pkg.keywords.includes('zipx'), 'keywords contain zipx (search hit)')

const range = pkg.engines?.dsh
expect(typeof range === 'string' && range.trim().length > 0, 'engines.dsh is declared')
expect(typeof range === 'string' && !range.includes('workspace:'), 'engines.dsh is not a workspace: range (installation refuses it)')

const patchRef = pkg.dsh?.bundle?.patch
expect(typeof patchRef === 'string', 'dsh.bundle.patch is declared')
expect(typeof patchRef === 'string' && existsSync(join(root, patchRef)), 'bundle patch file exists: ' + patchRef)

expect(existsSync(join(root, 'lib', 'index.js')), 'lib/index.js exists (run the build before publishing)')
expect(existsSync(join(root, 'icon.svg')), 'icon.svg exists (generator inlines it into the market entry)')
expect(typeof pkg.icon === 'string', 'package.json icon points at the icon')

const localeMeta = {}
for (const locale of ['zh', 'en']) {
  const file = join(root, 'locale', locale + '.json')
  if (!existsSync(file)) { problems.push('locale/' + locale + '.json exists'); continue }
  const dict = JSON.parse(readFileSync(file, 'utf8'))
  localeMeta[locale] = dict?.meta || {}
  const title = dict?.meta?.title || ''
  const desc = dict?.meta?.description || ''
  expect(String(title).length > 0 && String(desc).length > 0, 'locale/' + locale + '.json has meta.title + meta.description')
  expect(String(title).includes(locale === 'zh' ? 'DSH导演' : 'DSH Director'), 'locale/' + locale + ' title is the unified display name')
  if (locale === 'zh') expect(String(desc).includes('影视'), 'zh meta mentions 影视')
  if (dict?.meta?.detail) expect(existsSync(join(root, dict.meta.detail)), 'locale/' + locale + '.json meta.detail exists: ' + dict.meta.detail)
}
const zhDesc = String(localeMeta.zh?.description || '')
const enDesc = String(localeMeta.en?.description || '')
for (const phrase of ['精品影视', '多集短剧', '创意视频', '带货']) {
  expect(zhDesc.includes(phrase), 'zh description covers ' + phrase)
}
for (const phrase of ['premium films', 'short dramas', 'creative videos', 'product videos']) {
  expect(enDesc.toLowerCase().includes(phrase.toLowerCase()), 'en description covers ' + phrase)
}
for (const keyword of ['dsh导演', 'dsh-director', '精品影视', '多集短剧', '创意视频', '带货视频']) {
  expect(Array.isArray(pkg.keywords) && pkg.keywords.includes(keyword), 'keywords include ' + keyword)
}
const marketFile = join(root, 'market', 'index.json')
if (existsSync(marketFile)) {
  const market = JSON.parse(readFileSync(marketFile, 'utf8'))
  const entry = market?.plugins?.[0]
  expect(market?.format === 1 && entry?.name === pkg.name, 'market/index.json is format 1 for ' + pkg.name)
  // 2026-11-25：索引登记的是**已发布**版本；本地构建不发布时索引必然落后，这是既定口径
  // （提交 376b99ed「keep market index on published version」）。要防的是反过来的错误：
  // 索引比本地包更新 ⇒ 生成器会去拉一个这个包根本没发布过的版本。
  const listed = (entry?.versions || []).map(v => String(v?.version || '')).filter(Boolean)
  const cmpVer = (a, b) => {
    const pa = String(a).split('.').map(n => Number(n) || 0)
    const pb = String(b).split('.').map(n => Number(n) || 0)
    for (let i = 0; i < 3; i++) { if (pa[i] !== pb[i]) return pa[i] - pb[i] }
    return 0
  }
  const newest = listed.slice().sort(cmpVer).pop() || ''
  expect(entry?.version === undefined, 'market/index.json keeps versions[] (no single version field)')
  expect(!!newest && cmpVer(newest, pkg.version) <= 0,
    'market/index.json lists a version not newer than the package (' + newest + ' <= ' + pkg.version + ')')
  if (newest && newest !== String(pkg.version)) {
    ok.push('local build ' + pkg.version + ' is unpublished; index stays on ' + newest)
  }
  expect(entry?.title?.zh === localeMeta.zh?.title && entry?.title?.en === localeMeta.en?.title, 'market title matches locale meta')
  expect(String(entry?.description?.zh || '').includes('精品影视'), 'market description covers 精品影视')
} else {
  problems.push('market/index.json exists (run npm run market:index)')
}

const files = Array.isArray(pkg.files) ? pkg.files : []
for (const required of ['cordis.patch.yml', 'lib/**/*.js', 'locale/*.json', 'icon.svg']) {
  expect(files.includes(required), 'files whitelist includes ' + required)
}
expect(existsSync(join(root, 'docs', 'DETAIL.zh.md')), 'docs/DETAIL.zh.md exists (market detail markdown)')
expect(existsSync(join(root, 'screenshots')) || true, 'screenshots directory (optional)')

for (const line of ok) console.log('ok    ' + line)
if (problems.length > 0) {
  for (const line of problems) console.log('MISS  ' + line)
  console.error('[zipx] market readiness FAILED (' + problems.length + ')')
  process.exit(1)
}
console.log('[zipx] market ready: ' + ok.length + ' checks')
