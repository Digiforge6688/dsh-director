import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
registerHooks({ resolve(specifier, context, nextResolve) { if (specifier === '@deepseek-ai/dsh-tools') { return { url: 'file:///E:/zipx/zipx-pro/integrations/dsh-plugin/scripts/dsh-tools-stub.mjs', shortCircuit: true } } return nextResolve(specifier, context) } })
const lib = await import('file:///C:/Users/Administrator/.dsh/profiles/web/node_modules/dsh-director/lib/index.js')
const tools = new Map()
const ctx = { tools: { register: t => tools.set(t.name, t) }, inject() {}, get() { return undefined }, on() {}, effect() {}, logger: { info() {}, warn() {} } }
const token = JSON.parse(readFileSync(process.env.USERPROFILE + '\\.zipx\\dialogue-token.json', 'utf8')).token
await lib.apply(ctx, { baseUrl: 'http://127.0.0.1:8000', token, language: 'zh' })
const tool = tools.get('zipx_step_result')
const v = await tool.execute({ project_id: 'b10073fa-adfd-43e2-81b2-a3d37384c486', step: 'shots_hitl', max_media: 2 }, { agent: { id: 'audit2' } })
const m = tool.output.presentationMeta({}, v)
console.log(JSON.stringify({ tools: tools.size, step: v.step, summary: v.summary, media: v.media_total, textSource: v.text_source, metaKind: m.kind, metaMedia: m.media.map(x => ({ kind: x.kind, label: x.label, proxied: String(x.url).slice(0, 30) })) }, null, 1))
