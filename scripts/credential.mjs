#!/usr/bin/env node
/**
 * 验收脚本的凭证解析（唯一实现，2026-11-25）。
 *
 * 为什么有这一层：2026-11-13 起账号令牌迁到 DSH Credentials（zipx/account），配对
 * 令牌仍是 ~/.zipx/dialogue-token.json。audit.mjs / e2e-write.mjs 原来各自只读那一个
 * 文件 ⇒ 本机 2026-11-23 配对文件被迁移（目录里只剩 .migrated / .bak）后，两条验收
 * 直接抛 ENOENT，日志看起来像"插件坏了"，实际是"这台机器没有凭证"。
 *
 * 解析顺序与 Host（src/index.ts 的令牌链）一致：
 *   ZIPX_TOKEN > ZIPX_TOKEN_FILE > ~/.zipx/dialogue-token.json > ~/.zipx/account-token.json
 * 都没有就返回空串；调用方必须打一条**能照做**的提示，不许抛裸 ENOENT。
 *
 * 边界（如实说）：DSH Credentials 里的 zipx/account 记录只有 Host 进程能读，独立
 * node 脚本读不到；那种情况请用 ZIPX_TOKEN 传入，或在 DSH 面板里重新配对。
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export function tokenCandidates() {
  const files = []
  if (process.env.ZIPX_TOKEN_FILE) files.push(process.env.ZIPX_TOKEN_FILE)
  files.push(join(homedir(), '.zipx', 'dialogue-token.json'))
  files.push(join(homedir(), '.zipx', 'account-token.json'))
  return files
}

function readTokenFile(file) {
  try {
    return String(JSON.parse(readFileSync(file, 'utf8')).token || '')
  } catch {
    return ''
  }
}

/** 令牌来自哪里（env:/文件路径），没有就是空串。用于打印证据，不打印令牌本身。 */
export function tokenSource() {
  if (process.env.ZIPX_TOKEN) return 'env:ZIPX_TOKEN'
  for (const file of tokenCandidates()) {
    if (!existsSync(file)) continue
    if (readTokenFile(file)) return file
  }
  return ''
}

export function resolveToken() {
  if (process.env.ZIPX_TOKEN) return String(process.env.ZIPX_TOKEN)
  const source = tokenSource()
  return source ? readTokenFile(source) : ''
}

/** 读不到凭证时给一条能照做的提示（三选一），不冒充"接口坏了"。 */
export function credentialHint() {
  return '没有可用凭证：ZIPX_TOKEN 未设置，且 ' + tokenCandidates().join(' / ') +
    ' 都不存在或没有 token。照做其一：① 在 DSH 面板点「连接设置」重新配对；' +
    '② 运行 node scripts/pair.ts；③ 临时用 ZIPX_TOKEN=<jwt> 传入。'
}
