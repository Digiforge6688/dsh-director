#!/usr/bin/env node
/**
 * P1/P2 panel guard: the conversation-first shell really renders.
 *
 * This is a structural render test, not a browser test: it runs the factory
 * bundle with a tiny React stub and asserts that every surface the plan
 * promises is registered and produces human-visible text.
 */
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXPECTED_TOOLS } from './tool-count.mjs'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const code = await readFile(join(root, 'lib', 'client.js'), 'utf8')

let failures = 0
function check(name, ok, detail) {
  if (ok) console.log('[ok] ' + name)
  else { failures += 1; console.error('[FAIL] ' + name + (detail ? ' - ' + String(detail).slice(0, 300) : '')) }
}

function makeReact() {
  const cells = []
  let cursor = 0
  const next = () => cursor++
  return {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children: children.flat(Infinity) }
    },
    useState(init) {
      const at = next()
      if (!(at in cells)) cells[at] = typeof init === 'function' ? init() : init
      return [cells[at], function (v) { cells[at] = typeof v === 'function' ? v(cells[at]) : v }]
    },
    useEffect() { next() },
    useMemo(fn) { next(); return fn() },
    useRef(value) {
      const at = next()
      if (!(at in cells)) cells[at] = { current: value }
      return cells[at]
    },
    useCallback(fn) { next(); return fn },
  }
}

function textOf(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node.type === 'function') return textOf(node.type(Object.assign({}, node.props, { children: node.children })))
  if (!node.children) return ''
  return node.children.map(textOf).join('')
}

function load(search) {
  let handoff = null
  const win = {
    __ModuleLoader__: { load(h) { handoff = h } },
    location: { search: search || '', pathname: '/', href: 'http://127.0.0.1:3080/' + (search || ''), hash: '' },
    history: { replaceState() {} },
    requestAnimationFrame() { return 0 },
    setTimeout() { return 0 },
  }
  const doc = {
    head: { appendChild() {} },
    body: { appendChild() {}, removeChild() {} },
    createElement() { return { setAttribute() {}, textContent: '' } },
  }
  new Function('window', 'document', 'navigator', 'URLSearchParams', code)(win, doc, { clipboard: null }, URLSearchParams)
  if (!handoff) throw new Error('client bundle did not call __ModuleLoader__.load')
  const components = []
  const dicts = {}
  const ctx = {
    locale: {
      bind() { return function (key, params) { return key } },
      register(ns, d) { dicts[ns] = d; return function () {} },
    },
    effect(fn) { fn(); return function () {} },
    get() { return undefined },
    inject() {},
    slots: {
      inject(name, cb) { try { cb() } catch (e) { throw new Error('slot inject failed (' + name + '): ' + e.message) } },
      register(def, comp) { components.push({ def, comp }); return { dispose() {} } },
    },
  }
  const mod = handoff.factory(function (name) { return name === 'react' ? makeReact() : {} })
  mod.apply(ctx)
  return { components, dicts }
}

function render(components, slotName, key, props) {
  const entry = components.find(c => c.def && c.def.name === slotName && (key === undefined || c.def.key === key))
  if (!entry) throw new Error('missing slot ' + slotName + (key ? '/' + key : ''))
  const zh = DICTS.zipx && DICTS.zipx.zh ? DICTS.zipx.zh : {}
  const t = (k, params) => String(zh[k] !== undefined ? zh[k] : k).replace(/\{(\w+)\}/g, (m, p) => (params && params[p] !== undefined ? String(params[p]) : m))
  const React = makeReact()
  const tree = (function expand(node) {
    if (node === null || node === undefined) return node
    if (Array.isArray(node)) return node.map(expand)
    if (typeof node !== 'object') return node
    if (typeof node.type === 'function') return expand(node.type(Object.assign({}, node.props, { children: node.children })))
    return { type: node.type, props: node.props, children: (node.children || []).map(expand) }
  })(React.createElement(entry.comp, Object.assign({ t, sessionId: 'sess-1', inputActions: { setDraft() {}, submit() {} } }, props || {})))
  return { text: textOf(tree), tree }
}

const loaded = load('?zipx_shell=full')
const DICTS = loaded.dicts
const components = loaded.components
check('factory id/package', code.includes("id: 'dsh-director'"), '')
check('dictionary parity', DICTS.zipx && Object.keys(DICTS.zipx.zh).length === Object.keys(DICTS.zipx.en).length, JSON.stringify({ zh: Object.keys(DICTS.zipx.zh).length, en: Object.keys(DICTS.zipx.en).length }))

const thin = load('?zipx_shell=thin')
check('thin shell hides the second navigation', !thin.components.some(c => c.def && c.def.name === 'main' && c.def.key === 'zipx'), '')
const MAIN_TEXT = render(components, 'main', 'zipx').text
check('main = project library', MAIN_TEXT.includes('项目库'), MAIN_TEXT.slice(0, 120))
check('main has new project', render(components, 'main', 'zipx').text.includes('新建项目'), '')
check('header chip when unbound', render(components, 'conversation.session.header.actions').text.includes('选择 ZipX 项目'), '')
check('composer dock registered', components.some(c => c.def.name === 'conversation.composer.dock'), '')
check('hero entry registered', components.some(c => c.def.name === 'conversation.hero.options'), '')
check('settings section', render(components, 'settings.section').text.includes('ZipX 连接与账号'), render(components, 'settings.section').text.slice(0, 160))

const cards = components.filter(c => c.def.name === 'tool.call.toolview')
check(EXPECTED_TOOLS + ' keyed tool cards', cards.length === EXPECTED_TOOLS, cards.length)
const WB_TEXT = render(components, 'sidebar.right.pane.tab', 'dsh-director/workbench').text
check('workbench tab body', WB_TEXT.includes('还没有绑定项目'), WB_TEXT.slice(0, 200))
// R4 §6.4：右栏只暴露 3 个 tab —— 导演台 / 资产 / 交付；thin 与 full 同一套。
const RIGHT_TABS = components.filter(c => c.def.name === 'sidebar.right.pane.tab').map(c => c.def.key)
check('right sidebar exposes exactly three tabs',
  RIGHT_TABS.length === 3 && RIGHT_TABS.join(',') === 'dsh-director/workbench,dsh-director/assets,dsh-director/delivery',
  RIGHT_TABS.join(','))
const FULL_RIGHT = load('?zipx_shell=full').components.filter(c => c.def.name === 'sidebar.right.pane.tab').map(c => c.def.key)
check('full shell registers the same three tabs', FULL_RIGHT.length === 3 && FULL_RIGHT.join(',') === RIGHT_TABS.join(','), FULL_RIGHT.join(','))
check('legacy tabs are no longer registered', !RIGHT_TABS.some(k => /artifact|studio|knowledge|review|settings/.test(k)), RIGHT_TABS.join(','))
// 导演台必须包含：14 步状态列表（点 + 右对齐事实）、本步产物、待决定 1 条、最近 3 条、制作单。
check('workbench is the director console',
  code.includes('workbench.stepsTitle') && code.includes('workbench.artifactTitle')
  && code.includes('workbench.decisionTitle') && code.includes('workbench.recentTitle')
  && code.includes('workbench.record'))
check('workbench reads the production-state overview', code.includes("'/overview'") && code.includes('rootEpisodes') && code.includes('reloadTick'))
check('workbench step facts are 章/场/镜/帧/条/秒',
  code.includes('STAGE_FACT_UNITS')
  && ['unit.chapters', 'unit.scenes', 'unit.shots', 'unit.frames', 'unit.videos', 'unit.seconds'].every(k => code.includes(k)))
check('workbench can scope to an episode sub-project',
  code.includes('rootEpisodes') && code.includes('scopeId') && code.includes('workbench.episode'))
// 2026-11-22：绑定行存在但属于另一个 ZipX 账号时，不能再显示"未绑定项目"——那是
// 不同的原因、不同的恢复方式（重新配对 vs 绑定项目）。
check('other-account binding is explained, not hidden',
  code.includes('other_account') && code.includes('workbench.otherAccount'))
check('settings nav is named after the plugin',
  DICTS.zipx.zh['settings.nav'] === 'DSH导演' && DICTS.zipx.en['settings.nav'] === 'DSH Director',
  DICTS.zipx.zh['settings.nav'])
// "另有一扇门"必须写在界面里，而不是只写在聊天记录里：用户就是按插件名去找设置
// 却找不到的。两个语言都要有这条路标，以及"右栏打不开"时的诚实回退。
check('settings entry says where the other door is',
  typeof DICTS.zipx.zh['settings.entryHint'] === 'string' && DICTS.zipx.en['settings.entryHint'] !== undefined
  && typeof DICTS.zipx.zh['settings.openFailed'] === 'string' && DICTS.zipx.en['settings.openFailed'] !== undefined
  && typeof DICTS.zipx.zh['settings.open'] === 'string' && DICTS.zipx.en['settings.open'] !== undefined)
// 2026-11-21：采纳/退回不生成任何东西、不花 credits，却在面板里绕一圈让模型转述
// （"采纳这条修改：r-xxx"）。它们必须直接写回；可行动作由后端 actions 派生。
// 2026-11-21：后台任务的卡片不能永远停在「运行中」。宿主没有 job→卡片的写接口，
// 所以卡片自己读 /result?brief 盯产物版本（落盘即换成本次预览，并自动打开工作台）。
check('watch card follows the artifact by itself',
  code.includes('useStepPreview(') && code.includes('&brief=1'))
check('repair buttons write back instead of asking the model',
  code.includes('repairAction(') && code.includes('/repair/') && code.includes('r.actions'))
// E：付费只有一条路径 —— 零成本 preview → 决定卡 → 用户确认 → dispatch
// （confirm:true + idempotency_key）。没有 window.confirm，也不直连步骤端点。
check('paid actions never use window.confirm or legacy step endpoints',
  !code.includes('window.confirm(ask)') && !code.includes("'/steps/'"))
check('paid actions go preview -> dispatch with an idempotency key',
  code.includes("'/preview'") && code.includes("'/dispatch'")
  && code.includes('idempotency_key') && code.includes('confirm: true'))
check('decision card keeps the quote kind and the honest states',
  code.includes('card.decision.quotePrecheck') && code.includes('card.decision.quoteUnknown')
  && code.includes('card.decision.canStop') && code.includes('card.decision.confirm'))
check('decision card shows balance when the quote is paid',
  code.includes('card.decision.balance') && code.includes('card.decision.balanceUnknown'))
// A：颜色只走 DSH 的 --dsw-*（含亮/暗双回退），不再用 --dsh-color-* 或单一写死色。
check('colors use --dsw-* tokens with light/dark fallbacks',
  code.includes('--dsw-alias-') && !code.includes('--dsh-color-') && code.includes('light-dark('))
// B：底部「制作单」是 Studio 深链 /studio/{id}?tab={step}&panel=record。
check('studio deep links carry tab and panel',
  code.includes("'/studio/'") && code.includes("'tab='") && code.includes("'panel='"))
// 2026-11-22：分镜/关键帧/视觉资产都在**剧集子项目**里；面板只读母项目时永远是空。
check('assets tab includes episode artifacts',
  code.includes("'/episodes'") && code.includes('epGroups') && code.includes('label + ' )
  && code.includes('/artifacts?slim=1&media=1'))
check('delivery tab body', render(components, 'sidebar.right.pane.tab', 'dsh-director/delivery').text.includes('交付检查单'), '')
// 连接设置仍在 DSH 全局设置（settings.section）；知识库也在同一页展开，不占第 4 个 tab。
check('settings remains in the global settings section',
  components.some(c => c.def.name === 'settings.section') && code.includes('function SettingsTab'))
check('knowledge base stays reachable from settings',
  code.includes('showKb') && code.includes('KnowledgeTab'))
check('library header offers connection settings', MAIN_TEXT.includes('连接设置'), MAIN_TEXT.slice(0, 200))
// 2026-11-23：项目详情里点一步，以前只换了个高亮，右侧栏什么都不出来（业主：
// "点击进去每个工作流都没有看到产物"）。现在点一步必须真的把工作台开在这一步上；
// 而分镜/关键帧只存在于剧集子项目，工作台必须能自动/明确地切到那一层。
check('project detail step opens that step in the workbench',
  code.includes("openRightTab('zipx-workbench', { projectId: projectId, step: id })"),
  '')
check('workbench routes a parent step to the episode that owns it',
  code.includes('rootEpisodes') && code.includes('scopeId[1]') && code.includes('workbench.episode'))
const legacy = load('?zipx_shell=legacy')
check('legacy shell still boots', render(legacy.components, 'main', 'zipx').text.includes('Studio（legacy）'), render(legacy.components, 'main', 'zipx').text.slice(0, 160))

const STAGE_IDS = ['story', 'plot_analysis', 'script', 'shared_visual_assets', 'episodes', 'episode_design', 'directing', 'storyboard_design', 'keyframes', 'shots_hitl', 'sound_design', 'edit_plan', 'compose', 'post_production']
const sampleStages = STAGE_IDS.map((id, i) => ({
  id,
  label: id,
  state: i < 2 ? 'approved' : (i === 2 ? 'needs_review' : 'not_started'),
  gate: { state: i === 2 ? 'warn' : i < 2 ? 'pass' : 'unchecked', score: i === 2 ? null : (i < 2 ? 8.1 : null), threshold: 7.5 },
  artifact: { counts: i === 0 ? { chapters: 12 } : i === 2 ? { scenes: 3, shots: 12, duration_s: 90 } : {} },
}))
const sampleOverview = {
  kind: 'project_card', project_id: 'p1',
  project: { id: 'p1', title: '夜航灯塔', current_step: 'script' },
  form: { kind: 'series' },
  episodes: [{ id: 'e1', episode_number: 1, current_step: 'storyboard_design' }],
  budget: { balance: 120 },
  stages: sampleStages,
  current: { step: 'script', label: '剧本创作' },
  next_step: 'storyboard_design', next_label: '分镜设计',
  next_suggestion: { label: '继续到分镜设计' },
}
const sampleState = { kind: 'state', project_id: 'p1', title: '夜航灯塔', current: { step: 'script', label: '剧本', produced: 2, expected: 4 }, gate: 'warn', next_suggestion: { label: '重做剧本' }, legal_actions_human: ['重做'], recent_events: [] }
const sampleFailureState = { kind: 'state', project_id: 'p1', title: '夜航灯塔', current: { step: 'keyframes', label: '关键帧' }, gate: 'fail', failure: { layer: 'generation', reason: 'provider 402', fix: '降时长后只重做失败的镜头', credits: 6, credits_kind: 'fixed', last_success_at: '2026-12-01 10:00' }, legal_actions_human: [], recent_events: [] }
const sampleUncheckedState = { kind: 'state', project_id: 'p1', title: '夜航灯塔', current: { step: 'script', label: '剧本' }, gate: 'unchecked', gate_rows: [{ step: 'script', tier: 'in_step', status: 'unchecked', score: null, threshold: 7.5 }], legal_actions_human: [], recent_events: [] }
const samplePreview = { kind: 'preview', project_id: 'p1', action: 'advance_step', allowed: true, reason: '可以推进', paid: true, credits: 10, cost_kind: 'step_fixed', currency: 'credits', downstream: ['storyboard_design'], step: 'script' }
const samplePreviewBlocked = { kind: 'preview', project_id: 'p1', action: 'advance_step', allowed: false, reason_human: '门禁未通过：7.6/7.5', paid: false, cost_kind: 'unknown', downstream: [] }
const sampleTrail = { kind: 'trail', project_id: 'p1', state: 'done', duration_s: 83, actions: ['advance_step', 'regenerate'], activities: [{ kind: 'decision', title: '判定 allow', status: 'done' }, { kind: 'result', title: '本步完成', status: 'done' }, { kind: 'artifact', title: '产物已保存', status: 'done' }] }
const sampleArtifacts = { kind: 'artifacts', project_id: 'p1', steps: [{ step: 'keyframes', status: 'ready', media: [{ path: 'a.png', kind: 'image', url: '/x.png' }] }] }
const sampleCost = { kind: 'cost', project_id: 'p1', balance: 120, estimate: 10, currency: 'credits', affordable: true }
const sampleResult = { kind: 'result', project_id: 'p1', step: 'story', label: '故事创作', status: 'confirmed', version: 3, summary: '12 章 / 16,268 字', has_content: true, text: '第1章 光幕上的零\n金色的光幕是从云里垂下来的。', text_source: 'story_text', text_chars: 16290, truncated: true, counts: { chapters: 12 }, gate: { overall: 'fail', score: 7.6, threshold: 7.5 }, media: [{ path: 'scene_0/first_frame.png', kind: 'image', url: '/x.png', label: '场景0 图' }], media_total: 1, empty_reason: '' }
const sampleWatch = { kind: 'watch', project_id: 'p1', step: 'script', job_id: 'zipx-step-1', complete: false, current_step: 'script', lifecycle: 'processing' }
const sampleDelivery = { kind: 'delivery', project_id: 'p1', has_compose: true, release_ok: true, counts: { pass: 3, warn: 0, fail: 0, pending: 0 }, checklist: [], media_url: '/m.mp4', evidence: [{ id: 'duration', state: 'pass', value: '148.1s' }, { id: 'loudness', state: 'unchecked' }] }
const sampleLocks = { kind: 'locks', project_id: 'p1', all_signed: false, locks: [{ key: 'story', signed: false, available: true }] }
const sampleProjects = { kind: 'projects', items: [{ id: 'p1', title: '夜航灯塔', current_step: 'script', gates: 'pass' }], total: 1 }
const sampleBind = { kind: 'bind', project_id: 'p1', session_id: 'sess-1', rebound: false, overview: sampleOverview }
const sampleDispatch = { kind: 'dispatch', tool: 'zipx_confirm_step', project_id: 'p1', state: 'dispatched', current_step: 'script' }

function cardText(key, meta) {
  return render(components, 'tool.call.toolview', key, { phase: 'result', block: { kind: 'tool-result', meta, content: [{ type: 'text', text: 'ok' }] } }).text
}
const STATE_TEXT = cardText('zipx_project_state', sampleState)
check('state card', STATE_TEXT.includes('项目状态') && STATE_TEXT.includes('夜航灯塔'), STATE_TEXT.slice(0, 200))
// C：overview 与 bind 之后都落成项目卡（不是通用 JSON）。
const PROJECT_TEXT = cardText('zipx_project_overview', sampleOverview)
check('project card: poster/title/form/episodes/stages/budget/next',
  PROJECT_TEXT.includes('夜航灯塔') && PROJECT_TEXT.includes('剧集') && PROJECT_TEXT.includes('1 集')
  && PROJECT_TEXT.includes('预算') && PROJECT_TEXT.includes('120') && PROJECT_TEXT.includes('分镜设计')
  && PROJECT_TEXT.includes('2 完成') && PROJECT_TEXT.includes('第 3/14 步'),
  PROJECT_TEXT.slice(0, 300))
check('project card only offers review + switch episode',
  PROJECT_TEXT.includes('在 Studio 审阅') && PROJECT_TEXT.includes('切换集'),
  PROJECT_TEXT.slice(0, 300))
// D：决定卡 / 任务轨迹 / 失败卡 / 产物卡各自可辨。
const DECISION_TEXT = cardText('zipx_preview_action', samplePreview)
check('decision card: question/why/quote/impact/stop',
  DECISION_TEXT.includes('需要你决定') && DECISION_TEXT.includes('可以执行') && DECISION_TEXT.includes('固定价')
  && DECISION_TEXT.includes('影响') && DECISION_TEXT.includes('可中止') && DECISION_TEXT.includes('在 Studio 审阅'),
  DECISION_TEXT.slice(0, 320))
const BLOCKED_TEXT = cardText('zipx_preview_action', samplePreviewBlocked)
check('blocked decision shows reason_human and does not pretend', BLOCKED_TEXT.includes('不能执行') && BLOCKED_TEXT.includes('门禁未通过'), BLOCKED_TEXT.slice(0, 300))
const TRAIL_TEXT = cardText('zipx_turn_receipt', sampleTrail)
check('trail card: actions/paid/duration/rows',
  TRAIL_TEXT.includes('任务轨迹') && TRAIL_TEXT.includes('2 个动作') && TRAIL_TEXT.includes('付费 2 次')
  && TRAIL_TEXT.includes('1m 23s') && TRAIL_TEXT.includes('查看制作单'), TRAIL_TEXT.slice(0, 300))
const FAILURE_TEXT = cardText('zipx_project_state', sampleFailureState)
check('failure card: layer/reason/last good/cheapest/retry price',
  FAILURE_TEXT.includes('失败') && FAILURE_TEXT.includes('generation') && FAILURE_TEXT.includes('provider 402')
  && FAILURE_TEXT.includes('最便宜修法') && FAILURE_TEXT.includes('重试价') && FAILURE_TEXT.includes('6 credits'),
  FAILURE_TEXT.slice(0, 320))
const UNCHECKED_TEXT = cardText('zipx_project_state', sampleUncheckedState)
check('unchecked gate says unscored, never paints 0', UNCHECKED_TEXT.includes('未评分') && !UNCHECKED_TEXT.includes('0.00'), UNCHECKED_TEXT.slice(0, 240))
check('artifacts card', cardText('zipx_artifacts', sampleArtifacts).includes('产物'), '')
const RESULT_TEXT = cardText('zipx_step_result', sampleResult)
check('result card', RESULT_TEXT.includes('故事创作') && RESULT_TEXT.includes('光幕上的零'), RESULT_TEXT.slice(0, 200))
check('result card is an artifact card with version', RESULT_TEXT.includes('产物') && RESULT_TEXT.includes('v3'), RESULT_TEXT.slice(0, 200))
check('result card truncation is explicit', RESULT_TEXT.includes('16290'), RESULT_TEXT.slice(0, 200))
check('cost card', cardText('zipx_cost', sampleCost).includes('余额'), '')
check('watch card', cardText('zipx_watch_step', sampleWatch).includes('进度'), '')
check('delivery card', cardText('zipx_delivery', sampleDelivery).includes('可以交付'), '')
check('delivery card renders F1 evidence, including unchecked faces',
  cardText('zipx_delivery', sampleDelivery).includes('时长') && cardText('zipx_delivery', sampleDelivery).includes('未检查'), '')
check('locks card', cardText('zipx_get_locks', sampleLocks).includes('四锁'), '')
check('projects card', cardText('zipx_list_projects', sampleProjects).includes('夜航灯塔'), '')
check('bind card renders the project card', cardText('zipx_bind_project', sampleBind).includes('在 Studio 审阅'), cardText('zipx_bind_project', sampleBind).slice(0, 200))
check('dispatch card', cardText('zipx_confirm_step', sampleDispatch).includes('执行回执'), '')

check('no fake chat placeholder', !code.includes('对话在 DSH 里进行'), '')
// 唯一允许的 textarea 是创建向导的母本输入框（其余输入都是单行 Field）。
check('exactly one textarea (create wizard)', (code.match(/textarea/g) || []).length === 1, (code.match(/textarea/g) || []).length)
check('textarea is the creation content box', code.includes("'data-zipx-create': 'content'"), '')

const CREATE = render(load('?zipx_new=novel&zipx_shell=full').components, 'main', 'zipx')
check('create wizard title', CREATE.text.includes('新建项目') && CREATE.text.includes('创建并绑定'), CREATE.text.slice(0, 200))
check('create wizard three modes', CREATE.text.includes('创意 → 视频') && CREATE.text.includes('小说 → 视频') && CREATE.text.includes('剧本 → 视频'), '')
const hasTextarea = (function find(node) {
  if (!node || typeof node !== 'object') return false
  if (Array.isArray(node)) return node.some(find)
  if (node.type === 'textarea') return true
  return (node.children || []).some(find)
})(CREATE.tree)
check('create wizard renders its textarea', hasTextarea, '')

const ASSETS = render(components, 'sidebar.right.pane.tab', 'dsh-director/assets')
check('assets tab body', ASSETS.text.includes('资产库'), ASSETS.text.slice(0, 160))
// 未注册的 tab 组件保留代码（不删能力），只是不再挂到右栏；这里钉住它们仍在。
check('knowledge/review components retained in code',
  code.includes('function KnowledgeTab') && code.includes('function ReviewTab')
  && !components.some(c => c.def.name === 'sidebar.right.pane.tab' && /knowledge|review/.test(String(c.def.key || ''))), '')
check('knowledge media routes wired', code.includes('knowledge/media/upload') && code.includes("'/zipx-kb/assets/upload'"), '')
check('project detail manages team and product', code.includes('/zipx-team/members') && code.includes('/product-images') && code.includes('/campaign-brief'), '')
const ASSET_TEXT2 = render(components, 'sidebar.right.pane.tab', 'dsh-director/assets').text
// 导出链接要带 projectId 才渲染（空状态没有项目）；这里钉住实现里真的拼了导出端点。
check('assets tab exports a zip', ASSET_TEXT2.includes('资产库') && code.includes("'/export?scope=final'") && code.includes("'/export?scope=all'"), ASSET_TEXT2.slice(0, 200))
check('media proxy route used', code.includes('/zipx-media'), '')
check('header action slot', code.includes('conversation.session.header.actions'), '')
check('composer dock slot', code.includes('conversation.composer.dock'), '')
check('right tab slot', code.includes('sidebar.right.pane.tab'), '')
check('budget route', code.includes('/zipx-budget'), '')
check('doctor route', code.includes('/zipx-doctor'), '')
check('commands registered', code.includes('commandUi') && code.includes("add('zipx'"), '')
check('@project trigger registered', code.includes("trigger: '@'") && code.includes('zipx-projects'), '')
check('@object trigger (shot/scene/character) registered',
  code.includes('zipx-objects') && code.includes('/stage/storyboard_design')
  && code.includes('/stage/shared_visual_assets'), '')
check('@ triggers are late-bound via ctx.inject (services are not ready at apply)',
  code.includes("ctx.inject(['inputTriggers']") && !code.includes("ctx.get('inputTriggers')"), '')
check('@object trigger resolves series shots from episode child projects',
  code.includes('loadFromEpisodes') && code.includes("/episodes"), '')
check('slash commands are late-bound via ctx.inject (commandUi is not ready at apply)',
  code.includes("ctx.inject(['commandUi']") && !code.includes("ctx.get('commandUi')"), '')

if (failures > 0) {
  console.error('[zipx] panel check failed: ' + failures)
  process.exit(1)
}
console.log('[zipx] panel check ok: chip + cards + workbench + settings')
