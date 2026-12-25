#!/usr/bin/env node
/**
 * ACI（Agent–Computer Interface）门禁：工具说明/系统提示词/失败回执的对外契约。
 *
 * 2026-12-11（对标 Anthropic《Writing effective tools for agents》）立的三条硬约束：
 *  1) 说明同构：每条核心工具说明都必须有「用它 / 不归它管 / 返回 / 费用 / 例」五段，
 *     长度受控（80–900 字符），且不许把开发日志（日期、「真机」）写进模型读的文档。
 *  2) 无幽灵工具：core 档的说明与系统提示词**只能引用 core 工具**。
 *     旧版提示词教模型调 zipx_abort / zipx_read_asset 等 core 档没有的工具，
 *     模型照做只会拿到「工具不存在」。
 *  2b) 合并不留空壳：zipx_project_state(detail="full") 取代 zipx_project_overview 之后，
 *     任何地方再出现 overview 这个名字都按幽灵工具处理（模板里已删，触发即红）。
 *  3) 失败可行动：failureText 必须给出人话原因 + 下一步，不许把后端 JSON 整段丢出来。
 *
 * 运行前置：先 `node scripts/build.mjs`（本脚本 import 构建产物 lib/tool-surface.js，
 * 与 check-tools.mjs 读 lib/index.js 的约定一致）。
 */
import { CORE_TOOLS } from './tool-count.mjs'
import { TOOL_SPECS, buildSystemPrompt, describeTool, failureText } from '../lib/tool-surface.js'

const problems = []
const CORE = new Set(CORE_TOOLS)
const REQUIRED_SECTIONS = ['用它：', '不归它管：', '返回：', '费用：', '例：']

function namesIn(text) {
  return [...new Set(String(text).match(/zipx_[a-z_]+/g) || [])]
}

// 1) 名单与说明必须一一对应（新增 core 工具却忘了写说明，在这里红）。
for (const toolName of CORE) {
  if (!TOOL_SPECS[toolName]) problems.push('core 工具缺少 ACI 说明：' + toolName)
}
for (const toolName of Object.keys(TOOL_SPECS)) {
  if (!CORE.has(toolName) && !String(toolName).startsWith('zipx_')) problems.push('非法的工具名：' + toolName)
}

// 2) 说明的形态、长度、幽灵工具、开发日志。
for (const toolName of CORE) {
  const text = describeTool(toolName, { available: CORE_TOOLS })
  if (!text) { problems.push('说明为空：' + toolName); continue }
  for (const section of REQUIRED_SECTIONS) {
    if (!text.includes(section)) problems.push(toolName + ' 缺少「' + section + '」段')
  }
  if (text.length < 80 || text.length > 900) problems.push(toolName + ' 说明长度 ' + text.length + '（应在 80–900）')
  const ghosts = namesIn(text).filter(name => !CORE.has(name))
  if (ghosts.length > 0) problems.push(toolName + ' 引用了 core 档不存在的工具：' + ghosts.join(', '))
  if (/\d{4}-\d{2}-\d{2}|真机|full 档/.test(text)) problems.push(toolName + ' 把开发日志/档位说明写进了模型文档')
  if (/JSON\.stringify/.test(text)) problems.push(toolName + ' 说明里出现了 JSON.stringify（应描述字段，不描述实现）')
}

// 3) 系统提示词只引用真的注册了的工具，并覆盖闭环的关键动作。
const prompt = buildSystemPrompt(CORE_TOOLS)
const promptGhosts = namesIn(prompt).filter(name => !CORE.has(name))
if (promptGhosts.length > 0) problems.push('系统提示词引用了未注册工具：' + promptGhosts.join(', '))
for (const required of ['zipx_project_state', 'zipx_preview_action', 'zipx_confirm_step', 'zipx_dispatch', 'zipx_watch_step', 'zipx_step_result', 'zipx_read_asset', 'zipx_abort', 'zipx_brief', 'zipx_write']) {
  if (!prompt.includes(required)) problems.push('系统提示词没有提到核心动作：' + required)
}
if (prompt.length > 2400) problems.push('系统提示词过长：' + prompt.length + ' 字符（应 ≤2400）')
const withoutAbort = CORE_TOOLS.filter(name => name !== 'zipx_abort')
const promptNoAbort = buildSystemPrompt(withoutAbort)
if (promptNoAbort.includes('zipx_abort')) problems.push('没有注册 abort 时提示词仍在教模型调用 zipx_abort')
if (!promptNoAbort.includes('没有中止工具')) problems.push('没有 abort 时应如实说明本档不能中止')

// 4) 失败回执：原因 + 下一步；没有原因时不许输出空白或 {}。
const conflict = failureText('写回失败', { detail: { code: 'artifact_version_conflict', message: '这一步已有 v3，写回必须带 base_version。' } }, '重读 brief 再写。')
if (!conflict.includes('这一步已有 v3') || !conflict.includes('下一步：') || !conflict.includes('artifact_version_conflict')) {
  problems.push('failureText 没有保住原因/下一步/错误码：' + conflict)
}
const empty = failureText('读不到', {}, '重试或如实说明。')
if (!empty.includes('后端没有给出原因') || empty.includes('{}')) problems.push('failureText 在无原因时应明确说没有原因：' + empty)

if (problems.length > 0) {
  console.error('[zipx] ACI check FAILED:\n  - ' + problems.join('\n  - '))
  process.exit(1)
}
console.log('[zipx] ACI ok: ' + CORE.size + ' core tools, descriptions ' +
  Math.min(...CORE_TOOLS.map(name => describeTool(name, { available: CORE_TOOLS }).length)) + '–' +
  Math.max(...CORE_TOOLS.map(name => describeTool(name, { available: CORE_TOOLS }).length)) + ' chars, prompt ' + prompt.length)
