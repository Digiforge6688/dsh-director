/**
 * 工具数：插件对 DSH 的**对外契约**，只在这里写一次。
 *
 * 2026-11-21：这个数字曾被抄在四个门禁里（check-tools / check-host / check-panel /
 * check-skill）。加两个工具时只改了 check-tools，另外三道全红，而且报的仍是「44」——
 * 读者会以为是工具真的丢了，而不是门禁没跟上。现在四个脚本都从本文件读。
 */
export const EXPECTED_TOOLS = 57
/** 2026-11-23（B10）：默认 core 档只有这些"导演原语"；full 档才注册其余 42 个。 */
export const CORE_TOOLS = [
  'zipx_list_projects', 'zipx_bind_project', 'zipx_create_project',
  'zipx_project_state', 'zipx_project_overview', 'zipx_preview_action',
  'zipx_chat', 'zipx_brief', 'zipx_write', 'zipx_review', 'zipx_render',
  'zipx_step_result', 'zipx_watch_step', 'zipx_plan', 'zipx_approve',
]
export const EXPECTED_CORE_TOOLS = CORE_TOOLS.length
