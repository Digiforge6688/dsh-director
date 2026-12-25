#!/usr/bin/env node
/**
 * MCP ↔ DSH 工具面一致性门禁（D1，2026-12-11）。
 *
 * 三件事：
 *  1) backend/scripts/tool_manifest.json 必须与 src/tool-surface.ts 现场渲染的结果一致
 *     （改了说明没跑 `npm run manifest` ⇒ 红，并告诉你跑哪条命令）；
 *  2) MCP 声明的每条工具要么来自 manifest（说明逐字一致），要么在 LOCAL_ALLOWED 里点名
 *     放行 —— 放行必须带理由，不许"又手写一份说明"悄悄回来；
 *  3) MCP 只 advertise 规范名（zipx_state 等旧名只作接收端别名，不出现在 tools/list）。
 *
 * 没有 python 时打印 SKIP 并返回 0（不冒充通过）；本仓/CI 有 python 时逐条真比对。
 */
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TOOL_SPECS, describeTool } from '../lib/tool-surface.js'

const here = dirname(dirname(fileURLToPath(import.meta.url)))
const repoRoot = dirname(dirname(here))
const problems = []

//: 允许保留本地说明的 MCP 工具：DSH 插件面**没有**对应的 ACI 说明（full 档内联描述，
//: 尚未纳入 tool-surface）。新增一条必须在这里写理由，否则门禁红。
const LOCAL_ALLOWED = {
  zipx_spec: 'DSH 面是 full 档工具，说明仍内联在 index.ts（下一步并入 tool-surface）',
  zipx_ready: '同上；MCP 独有的"就绪任务"读法',
  zipx_run: '同上；MCP 独有的单任务执行入口',
  zipx_continuity: '同上；DSH 面同名工具说明内联',
  zipx_telemetry: 'MCP 独有（DSH 面没有作者遥测工具）',
}

const tools = {}
for (const id of Object.keys(TOOL_SPECS).sort()) tools[id] = describeTool(id, { available: null })
const expected = JSON.stringify({ tools }, null, 1)

const manifestPath = join(repoRoot, 'backend', 'scripts', 'tool_manifest.json')
let committed
try {
  committed = JSON.parse(readFileSync(manifestPath, 'utf8'))
} catch (error) {
  problems.push('读不到 backend/scripts/tool_manifest.json：' + String(error.message || error))
}
if (committed) {
  const actual = JSON.stringify({ tools: committed.tools }, null, 1)
  if (actual !== expected) problems.push('tool_manifest.json 已过期（改了 tool-surface.ts 但没导出）：运行 npm run manifest 后提交')
  const manifestTools = committed.tools && typeof committed.tools === 'object' ? committed.tools : {}
  for (const allowed of Object.keys(LOCAL_ALLOWED)) {
    if (manifestTools[allowed]) problems.push('LOCAL_ALLOWED 里的 ' + allowed + ' 已经有 manifest 条目了：把它从放行表删掉')
  }
}

function runPython() {
  for (const bin of ['python', 'python3']) {
    try {
      return execFileSync(bin, ['backend/scripts/zipx_mcp.py', 'tools', '--json'], {
        cwd: repoRoot, encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'],
        // Windows 的 Python 默认按控制台代码页编码 stdout；不开 UTF-8 会把中文说明
        // 读成乱码，然后"说明不一致"的假红。CI 与容器都是 UTF-8。
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      })
    } catch (error) {
      if (error && error.code === 'ENOENT') continue
      problems.push('MCP tools --json 失败：' + String((error && error.stderr) || error.message || error).slice(0, 400))
      return null
    }
  }
  return undefined
}

const raw = runPython()
if (raw === undefined) {
  console.log('[zipx] MCP parity SKIPPED: 本机没有 python（没有冒充通过）')
  process.exit(0)
}
let listed = []
if (raw) {
  try { listed = JSON.parse(raw) } catch (error) { problems.push('MCP tools --json 不是合法 JSON：' + String(error.message || error)) }
}
if (listed.length === 0 && problems.length === 0) problems.push('MCP 没有声明任何工具')

let fromManifest = 0
for (const tool of listed) {
  const name = String(tool.name || '')
  if (!/^zipx_[a-z_]+$/.test(name)) problems.push('MCP 工具名不合法：' + name)
  const source = String(tool.source || '')
  if (source === 'manifest') {
    fromManifest++
    const expectedText = (committed && committed.tools && committed.tools[name]) || ''
    if (!expectedText) problems.push(name + ' 标了 manifest 但 manifest 里没有它')
    else if (String(tool.description || '') !== expectedText) problems.push(name + ' 的说明与 manifest 不一致（MCP 与 DSH 已经不是同一份）')
  } else if (source === 'local') {
    if (!LOCAL_ALLOWED[name]) problems.push(name + ' 用了本地说明但没有在 LOCAL_ALLOWED 登记理由')
  } else {
    problems.push(name + ' 的 source 非法：' + source)
  }
}
for (const [name, reason] of Object.entries(LOCAL_ALLOWED)) {
  if (!listed.some(tool => tool.name === name)) problems.push('LOCAL_ALLOWED 里的 ' + name + ' 已不在 MCP 工具面：删掉这条放行（' + reason + '）')
}
if (listed.some(tool => tool.name === 'zipx_state')) problems.push('MCP 仍在 advertise 旧名 zipx_state（只允许接收端别名）')

if (problems.length > 0) {
  console.error('[zipx] MCP parity FAILED:\n  - ' + problems.join('\n  - '))
  process.exit(1)
}
console.log('[zipx] MCP parity ok: ' + listed.length + ' tools (' + fromManifest + ' from manifest, ' + (listed.length - fromManifest) + ' local)')
