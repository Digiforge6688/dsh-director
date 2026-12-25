/**
 * 工具数：插件对 DSH 的**对外契约**，只在这里写一次。
 *
 * 2026-11-21：这个数字曾被抄在四个门禁里（check-tools / check-host / check-panel /
 * check-skill）。加两个工具时只改了 check-tools，另外三道全红，而且报的仍是「44」——
 * 读者会以为是工具真的丢了，而不是门禁没跟上。现在四个脚本都从本文件读。
 */
export const EXPECTED_TOOLS = 56
/**
 * 2026-11-23（B10）：默认 core 档只放"导演原语"；full 档才注册其余工具。
 *
 * 2026-12-11（ACI 审阅 v2，按 517 个真实 DSH 会话重排）：
 *   + zipx_confirm_step / zipx_abort：推进与中止，core 缺它们就没有闭环；
 *   + zipx_read_asset：拆分前 103 次调用、0 错误，拆成 full 后归零；写稿角色是 core，
 *     没有它只能用 8000 字节选去重写整份产物；
 *   + zipx_dispatch：core 原先没有任何"结构化改"的入口，只能把整句话交给 zipx_chat，
 *     而 zipx_chat 的真实错误率是 33.7%（大量"只想问状态"被派发成付费动作）；
 *   - zipx_project_overview：已并入 zipx_project_state(detail="full")（60 vs 633 次）；
 *   - zipx_plan / zipx_approve：517 个会话里 18 / 1 次，多步巡航归 showrunner（full 档）。
 */
export const CORE_TOOLS = [
  'zipx_list_projects', 'zipx_bind_project', 'zipx_create_project',
  'zipx_project_state', 'zipx_preview_action',
  'zipx_confirm_step', 'zipx_dispatch', 'zipx_abort',
  'zipx_chat', 'zipx_brief', 'zipx_write', 'zipx_review', 'zipx_render',
  'zipx_read_asset', 'zipx_step_result', 'zipx_watch_step',
]
export const EXPECTED_CORE_TOOLS = CORE_TOOLS.length
