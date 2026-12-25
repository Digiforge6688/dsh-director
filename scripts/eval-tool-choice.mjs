#!/usr/bin/env node
/**
 * 真实会话的工具选择观测（D4，2026-12-11）。
 *
 * 为什么不是"金标题库打分"：DSH 的会话里大量是开发/运维任务，用户消息常常是
 * "审计/修复/看截图"，模型的第一调用往往是 zipx_connect / zipx_list_projects 这类
 * 前置动作。用"第一条 zipx 调用"当答案会把它误判成选错工具，算出来的错选率不可信。
 * 所以这个脚本只统计**可复核的事实**：
 *
 *   1) 每个 zipx 工具的真实调用次数与错误率（按工具，不按对话猜测）；
 *   2) 错误分类：审批未完成 / 传输 / 项目范围 / 参数 / 用户中止 / 其它——
 *      zipx_chat 的 33.7% 错误率如果全是"审批未完成"，那是**付费流程**问题，
 *      不是"模型选错工具"，两者不能混为一谈；
 *   3) 已不在当前工具面里的历史名字（真正的幽灵调用）；
 *   4) 每个会话的调用量分布（多少个会话真的在用工具，而不是零调用）。
 *
 * 用法：
 *   node scripts/eval-tool-choice.mjs                       # 默认扫 ~/.dsh/sessions
 *   node scripts/eval-tool-choice.mjs --sessions <dir> --filter zipx-pro
 *   node scripts/eval-tool-choice.mjs --json > report.json
 *
 * 诚实边界：本脚本不判断"这次该不该选这个工具"——那需要人工标注或第二个模型
 * 做裁判；标注集是后续工作，报告里不编造错选率。
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'
import { zstdDecompressSync } from 'node:zlib'

const here = dirname(dirname(fileURLToPath(import.meta.url)))
const argv = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = argv.indexOf('--' + name)
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback
}
const sessionsRoot = arg('sessions', join(homedir(), '.dsh', 'sessions'))
const filter = arg('filter', 'zipx')
const asJson = argv.includes('--json')
const top = Number(arg('top', '15')) || 15

if (!existsSync(sessionsRoot)) {
  console.error('[eval] sessions 目录不存在：' + sessionsRoot)
  process.exit(2)
}

// 当前工具面 = 构建产物里的名字（与 check-tools.mjs 同一个事实来源）。
const builtPath = join(here, 'lib', 'index.js')
const known = new Set()
if (existsSync(builtPath)) {
  const built = readFileSync(builtPath, 'utf8')
  for (const m of built.matchAll(/name: 'zipx_[a-z_]+'/g)) known.add(m[0].slice(7, -1))
}

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) walk(p, out)
    else if (entry.name.endsWith('.jsonl.zstd')) out.push(p)
  }
  return out
}

function classify(text) {
  const s = String(text || '')
  if (/tool call aborted|aborted before|interrupted/i.test(s)) return 'aborted'
  if (/确认卡|付费动作被拒绝|rejected this paid|user rejected|拒绝/.test(s)) return 'approval'
  if (/fetch failed|ECONN|network|socket|timeout|timed out|读超时/i.test(s)) return 'transport'
  if (/not found|access denied|缺少 project_id/i.test(s)) return 'scope'
  if (/invalid arguments|missing required|参数/.test(s)) return 'param'
  return 'other'
}

const stats = {
  sessions: 0, calls: 0, errors: 0,
  byTool: {}, errorKinds: {}, otherErrors: [],
  legacyNames: {}, sessionsWithCalls: 0, callsPerSession: [],
}
for (const file of walk(sessionsRoot, [])) {
  if (filter && !file.includes(filter)) continue
  stats.sessions++
  let lines
  try { lines = zstdDecompressSync(readFileSync(file)).toString('utf8').split('\n').filter(Boolean) }
  catch { continue }
  let n = 0
  for (const line of lines) {
    let rec
    try { rec = JSON.parse(line) } catch { continue }
    if (rec.type !== 'tool/ptc-dispatch' || !rec.data) continue
    const name = rec.data.name
    if (!/^zipx_/.test(name || '')) continue
    n++; stats.calls++
    const row = stats.byTool[name] || (stats.byTool[name] = { calls: 0, errors: 0, kinds: {} })
    row.calls++
    if (!known.has(name)) stats.legacyNames[name] = (stats.legacyNames[name] || 0) + 1
    if (rec.data.isError) {
      stats.errors++; row.errors++
      const text = (rec.data.content || []).map(c => c.text || '').join(' ')
      const kind = classify(text)
      row.kinds[kind] = (row.kinds[kind] || 0) + 1
      stats.errorKinds[kind] = (stats.errorKinds[kind] || 0) + 1
      if (kind === 'other' && stats.otherErrors.length < 20) {
        stats.otherErrors.push({ tool: name, text: text.replace(/\s+/g, ' ').slice(0, 180) })
      }
    }
  }
  if (n) stats.sessionsWithCalls++
  stats.callsPerSession.push(n)
}

const rows = Object.entries(stats.byTool).sort((a, b) => b[1].calls - a[1].calls)
const pct = (x, total) => total ? Math.round((x / total) * 1000) / 10 : 0

if (asJson) {
  console.log(JSON.stringify({ ...stats, rows, knownTools: known.size }, null, 2))
} else {
  console.log('[eval] sessions=' + stats.sessions + ' withCalls=' + stats.sessionsWithCalls +
    ' calls=' + stats.calls + ' errors=' + stats.errors + ' (' + pct(stats.errors, stats.calls) + '%)')
  console.log('[eval] error kinds: ' + Object.entries(stats.errorKinds).map(([k, v]) => k + '=' + v + '(' + pct(v, stats.errors) + '%)').join(' '))
  const legacy = Object.entries(stats.legacyNames)
  console.log('[eval] 不在当前工具面的历史名字（本轮删除/改名的旧调用）：' + (legacy.length ? legacy.map(([k, v]) => k + '×' + v).join(' ') : 'none (当前工具面 ' + known.size + ' 个)'))
  console.log('[eval] top tools (calls / error%):')
  for (const [name, row] of rows.slice(0, top)) {
    console.log('  ' + String(row.calls).padStart(5) + '  ' + String(pct(row.errors, row.calls)).padStart(5) + '%  ' + name +
      (row.errors ? '  [' + Object.entries(row.kinds).map(([k, v]) => k + ':' + v).join(',') + ']' : ''))
  }
  if (stats.otherErrors.length) {
    console.log('[eval] 未归类错误样本：')
    for (const e of stats.otherErrors) console.log('  - ' + e.tool + ' | ' + e.text)
  }
}
