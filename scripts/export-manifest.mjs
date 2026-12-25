#!/usr/bin/env node
/**
 * 把 DSH 工具面的说明导出成语言中立的 manifest，给 MCP 服务读（D1，2026-12-11）。
 *
 * 为什么需要它：MCP（Python）与 DSH 插件（TypeScript）是两套部署，但"某个工具是什么、
 * 返回什么、花不花钱"只能有一份定义。此前两边各写一份，连名字都不一致
 * （zipx_state vs zipx_project_state）。现在唯一的定义点是 src/tool-surface.ts，
 * 本脚本把它渲染成 JSON；MCP 在容器里读同一份文件，门禁 check-mcp-parity.mjs
 * 在 manifest 过期（改了说明却忘了导出）时变红。
 *
 * 输出两份：
 *   lib/tool-manifest.json                 —— 构建产物（随 lib/ 重建，gitignore）
 *   backend/scripts/tool_manifest.json     —— MCP 容器里读的那一份（入库，供 gate 比对）
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TOOL_SPECS, describeTool } from '../lib/tool-surface.js'

const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const repoRoot = dirname(dirname(pluginRoot))
const tools = {}
for (const id of Object.keys(TOOL_SPECS).sort()) {
  tools[id] = describeTool(id, { available: null })
}
const body = JSON.stringify({ tools }, null, 1)
const payload = {
  version: createHash('sha1').update(body).digest('hex').slice(0, 12),
  generated_by: 'integrations/dsh-plugin/scripts/export-manifest.mjs',
  note: '唯一来源：integrations/dsh-plugin/src/tool-surface.ts。只放 ACI 说明（DSH 面有的工具）；MCP 本地工具在 gate 里点名放行。',
  tools,
}
const text = JSON.stringify(payload, null, 1) + '\n'
const targets = [join(pluginRoot, 'lib', 'tool-manifest.json'), join(repoRoot, 'backend', 'scripts', 'tool_manifest.json')]
for (const target of targets) {
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, text, 'utf8')
}
console.log('[zipx] tool manifest v' + payload.version + ': ' + Object.keys(tools).length + ' tools → ' +
  targets.map(p => p.replace(repoRoot, '.')).join(', '))
