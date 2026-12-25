/**
 * ZipX 工具面（ACI，Agent–Computer Interface）的唯一声明点。
 *
 * 为什么要有这个文件（2026-12-11，对标 Anthropic《Writing effective tools for agents》）：
 *  1) 工具 description 是**模型读的文档**，不是更新日志：必须是「做什么 / 什么时候用 /
 *     什么时候别用 / 返回什么 / 花不花钱 / 一个例子」的同构短句，而不是一段带日期的战报。
 *  2) 工具之间要有明确边界。模型最常见的错误不是不会调，而是**调错兄弟工具**
 *     （state 还是 step_result？chat 还是 confirm_step？）。
 *  3) 工具面与系统提示词、技能文档会漂移。这里把「可用工具集合」当参数传进来，
 *     描述与提示词都按**本次真的注册了哪些工具**渲染，绝不提不存在的工具（幽灵工具）。
 *  4) 失败回执要可行动（Anthropic：error responses should steer the agent），
 *     不是把后端 JSON 切片丢给模型。
 *
 * 纪律：这里只写**渲染用的事实**（做什么/边界/返回/费用）。参数 schema 仍在 index.ts
 * 的工具定义里（一处定义，一处校验）。新增核心工具 = 在 TOOL_SPECS 加一条 +
 * CORE_TOOLS 加一个名字；scripts/check-aci.mjs 会钉住两边一致。
 */

export interface ToolSpec {
  /** 一句话职责（会补句号）。 */
  summary: string
  /** 触发场景（用户会怎么说 / 什么时候必须调）。2–3 条，用「；」分隔。 */
  useWhen: string[]
  /** 兄弟工具边界：这件事不归它管，归谁。 */
  notFor: string
  /** 模型能读到的关键返回字段（用后端的真实字段名，便于下一步调用）。 */
  returns: string
  /** 费用口径：免费 / 付费 / 混合。必须如实，不能把「动作免费」写成「不花钱」。 */
  cost: string
  /** 一个可直接照抄的调用例子（参数名必须与 schema 一致）。 */
  example: string
  /** 同簇工具（只在本次真的注册了才渲染）。 */
  related?: string[]
  /** 只有 full 档才成立的一句话（所列工具都在时才渲染）。 */
  fullOnly?: { tools: string[]; line: string }
}

export const TOOL_SPECS: Record<string, ToolSpec> = {
  zipx_project_state: {
    summary: '读项目权威状态卡：当前步骤、真实进度、门禁三态、本轮可做、下一步建议；detail="full" 一次拿齐剧集与交付',
    useWhen: [
      '用户问「做到哪一步了 / 卡在哪 / 能不能做某步」',
      '每次动手之前建立事实（不要凭记忆回答）',
      '用户问「整部片几集 / 能不能交付」时改用 detail="full"（同一工具，别换工具）',
    ],
    notFor: '要看某一步的正文与媒体截面，用 zipx_step_result；要读/写某一步的契约，用 zipx_brief',
    returns: 'current（step / lifecycle / produced / expected / is_locked / is_complete）、gates.overall、legal_actions_human、next_suggestion；detail="full" 追加 episodes[]、delivery、stages[]、expert_redo（专家修复单摘要）、cost_summary（逐镜成本估算汇总）',
    cost: '免费，不触发生成',
    example: 'zipx_project_state()；整部片：zipx_project_state(detail="full")',
    related: ['zipx_preview_action', 'zipx_step_result'],
  },

  zipx_preview_action: {
    summary: '零成本预检：这个动作能不能做、被哪道关卡拦、缺什么、是否付费、影响哪些下游、有哪些替代',
    useWhen: [
      '任何创作动作之前（推进 / 重做 / 修改 / 调风格 / 整链开工）',
      '用户问「这个能不能做 / 要花多少钱」',
    ],
    notFor: '它不执行、不写库、不扣费：推进用 zipx_confirm_step；动作与参数已经确定的改动用 zipx_dispatch（本档有的话），只有一整句带条件的修改才交给 zipx_chat',
    returns: 'allowed（true / false / null=判不了）、gate、reason_human、cost_estimate、downstream_impact、alternatives',
    cost: '免费',
    example: 'zipx_preview_action(action="advance_step")',
    related: ['zipx_confirm_step', 'zipx_project_state'],
  },

  zipx_confirm_step: {
    summary: '确认当前步骤的产出并起跑下一步（= 推进工作流）；只对当前步骤有效',
    useWhen: [
      '当前步骤已有产物，用户说「继续 / 下一步 / 确认」',
      'preview 对 advance_step 返回 allowed=true 之后',
      'preview 返回 override_gate_available=true 且用户明确要求「即使门禁未过也直接推进」时，传 override_gate=true；必须由 DSH 批准卡/一次性确认卡确认，模型不得自证',
    ],
    notFor: '重做已完成的一步（结构化改动用 zipx_dispatch；单镜用 zipx_render）；传别的步骤会 409 step_mismatch；不要用 override_gate 掩盖内容未产出完整、未质检/过期或四锁未签',
    returns: 'advance 是否受理（后台执行）、override_gate；真实是否推进用 zipx_watch_step 看状态',
    cost: '会起跑下一步生成：确认动作本身不计费，但下一步按实际用量扣费；链尾只收尾不生成',
    example: 'zipx_confirm_step(step="keyframes", override_gate=true, reason="用户要求直接推进")',
    related: ['zipx_preview_action', 'zipx_watch_step'],
  },

  zipx_dispatch: {
    summary: '把已经确定的动作与参数结构化派发（modify / style_adjust / batch_modify / restart），不经过自然语言分类',
    useWhen: [
      '用户点名要改什么，参数已经确定（改哪一步 / 哪一场 / 改成什么）',
      '不想让一句话再过一遍意图识别（分类错了就会改成别的东西）',
    ],
    notFor: '推进用 zipx_confirm_step；单镜重做用 zipx_render；只有一句条件复杂的人话才交给 zipx_chat',
    returns: 'state、actions[]、pipeline_fired（执行层有没有真的起跑）、reply、task_id',
    cost: '可能触发付费生成（由 ZipX 判决链决定；付费仍需用户在批准卡上确认）',
    example: 'zipx_dispatch(action="modify", instruction="第三场改成雨夜，保留无人机俯拍", action_params={scene: 3})',
    related: ['zipx_preview_action', 'zipx_chat'],
  },

  zipx_abort: {
    summary: '中止当前步骤的生成任务：置中止标志、释放执行锁、把项目状态置 failed',
    useWhen: ['用户说「停下 / 别做了 / 取消」', '发现派发错了、要立刻止损'],
    notFor: '不是回滚：已写入的产物、已扣的费用不会撤销；要改内容用重做 / 写回，不要用中止去「撤销」',
    returns: 'aborted、step、message（没生效时）',
    cost: '免费（侧效应：终止后台生成；已发出的付费调用可能仍完成）',
    example: 'zipx_abort(reason="用户要求停止")',
    related: ['zipx_watch_step'],
  },

  zipx_chat: {
    summary: '把用户原话交给 ZipX 导演对话层：意图识别 → 派发 → 执行 → 回执',
    useWhen: [
      '用户给的是带条件、带对象、带修改意见的一整句话（「第三场改成雨夜，但保留无人机俯拍」）',
      '结构化工具覆盖不到的长尾操作',
    ],
    notFor: '推进（用 zipx_confirm_step）；已经确定的动作（用 zipx_dispatch）；写回产物（用 zipx_brief + zipx_write）——这些都不该包成一句话',
    returns: 'intent_type、state、actions[]、reply、pipeline_fired',
    cost: '可能触发付费生成（由 ZipX 判决链决定；付费仍需用户在批准卡上确认）',
    example: 'zipx_chat(message="第三场改成雨夜，保留无人机俯拍")',
    related: ['zipx_preview_action', 'zipx_confirm_step'],
  },

  zipx_list_projects: {
    summary: '列当前账号的项目库（标题、当前步骤、门禁三态、更新时间），支持搜索与分页',
    useWhen: ['用户问「我有哪些项目 / 哪部卡住了」', '会话还没绑定项目，需要先挑一个'],
    notFor: '已经绑定、只问当前项目时不必调用',
    returns: 'items[]（id / title / current_step / gates）、total、page',
    cost: '免费',
    example: 'zipx_list_projects(q="灯塔", page_size=10)',
    related: ['zipx_bind_project'],
  },

  zipx_bind_project: {
    summary: '把某个项目绑定到本会话（之后所有 zipx_* 可省略 project_id），并切到 ZipX 导演身份',
    useWhen: ['用户选定项目之后', '要换到另一个项目时改绑'],
    notFor: '不要用它创建项目；也不要为了「看一眼」去绑定别的项目（会改掉本会话的默认项目）',
    returns: 'project_id、rebound，以及本会话的工作纪律',
    cost: '免费',
    example: 'zipx_bind_project(project_id="…")',
    related: ['zipx_list_projects'],
  },

  zipx_create_project: {
    summary: '新建一个 ZipX 项目：只建、不开工、不花钱',
    useWhen: ['用户给出故事想法 / 小说原文 / 剧本，要新开一部'],
    notFor: '改已有项目的母本（那要在原项目上修正，不是再建一部）；不要重复建同名项目',
    returns: 'project_id、session_id、bound（已自动绑到本会话）',
    cost: '免费（不生成；开工后才计费）',
    example: 'zipx_create_project(title="夜航", genre="悬疑", mode="idea", initial_content="<用户原话/原文>", episodes=6, duration_s=90)',
    related: ['zipx_project_state', 'zipx_bind_project'],
    fullOnly: { tools: ['zipx_update_project_input'], line: '改已有项目的母本：未开工时用 zipx_update_project_input。' },
  },

  zipx_brief: {
    summary: '读某一步的 ExpertBrief：这次由谁写、按什么契约（must / must_not / target / 上游版本）、验收标准、写回要用的 base_version',
    useWhen: ['写回任何产物之前（必须先读）', '想知道「这一步按什么标准写 / 改」'],
    notFor: '要产物正文与媒体用 zipx_step_result；要判决用 zipx_review',
    returns: 'expert、contract、acceptance、base_version.version、digest、output.schema、prompt.system（提示词全文）',
    cost: '免费、只读、无副作用',
    example: 'zipx_brief(step="script", variant="compact")',
    related: ['zipx_write', 'zipx_review'],
  },

  zipx_write: {
    summary: '把写好的某一步产物写回 ZipX（版本链 author=dsh，旧门禁标 stale，下游标旧）',
    useWhen: ['按 zipx_brief 写完 / 改完之后'],
    notFor: '它不生成、不重做；不要绕过 brief 直接覆盖别人刚写的那一版',
    returns: 'ok、version、chars、author、downstream_stale、gate_refresh',
    cost: '免费（但会触发后台按这一版重跑质检）',
    example: 'zipx_write(step="script", text="…", base_version=3, brief_digest="…")',
    related: ['zipx_brief', 'zipx_review'],
  },

  zipx_review: {
    summary: '只读评审某一步：确定性契约 + 最近门禁（pass / fail / warn / unchecked / not_applicable）',
    useWhen: ['写完 / 生成完想知道「过没过、为什么没过」'],
    notFor: '它不调判官、不改交付判决、不产生费用；要正式判决（跑判官）得另外发起门禁',
    fullOnly: { tools: ['zipx_run_gate'], line: '要正式判决：zipx_run_gate(step=…)。' },
    returns: 'status、critical、failures[]（label / detail）、not_applicable[]、note',
    cost: '免费',
    example: 'zipx_review(step="script")',
    related: ['zipx_brief', 'zipx_step_result'],
  },

  zipx_render: {
    summary: '镜头级渲染：先列可精修项或报价（免费），再只重做被点名的一项（付费）；专家修复单的靶子就带在这张表里',
    useWhen: [
      '用户点名「第 3 场第 1 镜 / 这个镜头」要重做或改',
      '要按专家修复单重做（targets 的 expert_ticket 给了 step_type / item_index / instruction）',
      '要估算单镜重做多少钱',
    ],
    notFor: '整步重做（那要重跑整步）；不要自己推算下标，item_index 只能来自 targets 或 expert_redo',
    returns: 'targets[]（item_index / label / step_type，专家点名的项另带 expert_ticket：codes / instruction / credits_estimate）、quote（credits）、render（status=regenerating）',
    cost: 'targets / quote 免费；render 付费（先报价，再让用户确认）',
    example: 'zipx_render(action="targets") → zipx_render(action="render", step_type="shots_hitl", item_index=3, instruction="…")',
    related: ['zipx_preview_action'],
  },

  zipx_step_result: {
    summary: '读某一步的产物预览：摘要、正文节选、计数、可播媒体、这一步的门禁与契约回执',
    useWhen: [
      '每次生成结束（watch 到终态，或 state 显示 is_complete）——必须调用，把结果交给用户',
      '用户问「写了什么 / 生成了什么」',
    ],
    notFor: '写回前的契约用 zipx_brief；要看完整正文（不是节选）用 zipx_read_asset',
    returns: 'has_content、summary、text（节选）、text_chars / truncated、media[] / media_total、gate、contracts、review.cues、expert_redo（本步专家修复单：哪一镜 / 权威下标 / 正向指令 / 预估积分）、cost_table（镜头步骤的逐镜成本估算）',
    cost: '免费',
    example: 'zipx_step_result(step="story", max_chars=1200)',
    related: ['zipx_watch_step', 'zipx_review'],
  },

  zipx_read_asset: {
    summary: '读某一步产物的完整正文（故事 / 剧本 / 分镜清单），按后端唯一读模型取正文，不是 JSON',
    useWhen: [
      '要重写或打磨整份产物、必须先看全文（step_result 的节选不够）',
      '用户问「把第 2 场原文给我 / 后面几章写了什么」',
    ],
    notFor: '只看摘要、计数与媒体用 zipx_step_result；写回要用 zipx_brief 拿契约与 base_version',
    returns: 'step、text（正文，按 max_chars 截断）、text_chars（真实总长）、raw_len、content（结构化产物）',
    cost: '免费、只读',
    example: 'zipx_read_asset(step="script", max_chars=20000)',
    related: ['zipx_step_result', 'zipx_brief'],
  },

  zipx_watch_step: {
    summary: '盯住某一步直到真实状态变化（直接读 WorkState，不读旧对话表）',
    useWhen: ['派发之后', '用户问「好了吗 / 还在跑吗」'],
    notFor: '它不推进、不重试；等待超时 ≠ 完成，必须如实说没等到终态',
    returns: '后台任务时是 job_id（完成会通知）；否则是 current_step / lifecycle / produced / expected / preview / timed_out',
    cost: '免费',
    example: 'zipx_watch_step(step="script", max_seconds=1800)',
    related: ['zipx_step_result', 'zipx_abort'],
  },

  zipx_plan: {
    summary: '读当前创作计划，或零成本提议一份新计划（任务 / 预算 / 付费检查点 / 理由）',
    useWhen: ['多步或整链推进之前，让用户先看要做什么、大概花多少'],
    notFor: '读/提议都不执行、不扣费；批准用 zipx_approve，单步推进用 zipx_confirm_step',
    returns: 'plan_id、status、tasks[]（paid）、reason_zh、validation',
    cost: '免费（propose 零成本，不生成）',
    example: 'zipx_plan(action="propose", instruction="把这部剧做完")',
    related: ['zipx_approve'],
  },

  zipx_approve: {
    summary: '批准一份创作计划，或放行一个付费检查点',
    useWhen: ['用户看完计划说「可以 / 开工」', '用户确认某个付费检查点'],
    notFor: '它不生成内容；单步推进用 zipx_confirm_step，不要为了推进去批准一份计划',
    returns: 'ok、plan_id / task_id、reply、status',
    cost: '会起跑任务（可能付费）：批准动作本身不扣费，后续任务按实际用量计费；默认停在第一个未确认的付费检查点，allow_paid_auto 只在用户明确要求全自动时用',
    example: 'zipx_approve(plan_id="…")',
    related: ['zipx_plan'],
  },
}

/**
 * 渲染一条工具说明。
 *
 * @param available 本次**真的注册了**的工具名；null/undefined = 全量档（不按工具过滤）。
 *                  传核心集合时，描述里只会出现核心工具——避免系统提示词/描述提到
 *                  本会话并不存在的工具（幽灵工具是 2026-12-11 审计发现的首要缺陷）。
 */
export function describeTool(id: string, opts: { available?: string[] | null } = {}): string {
  const spec = TOOL_SPECS[id]
  if (!spec) return ''
  const available = opts.available === undefined ? null : opts.available
  const canSee = (toolName: string) => available === null || available.includes(toolName)
  const trim = (text: string) => String(text || '').trim().replace(/。+$/, '')
  const lines = [
    trim(spec.summary) + '。',
    '用它：' + spec.useWhen.map(trim).join('；') + '。',
    '不归它管：' + trim(spec.notFor) + '。',
    '返回：' + trim(spec.returns) + '。',
    '费用：' + trim(spec.cost) + '。',
    '例：' + String(spec.example || '').trim(),
  ]
  const related = (spec.related || []).filter(canSee)
  if (related.length > 0) lines.push('同簇：' + related.join('、') + '。')
  if (spec.fullOnly && spec.fullOnly.tools.every(canSee)) lines.push(spec.fullOnly.line)
  return lines.join('\n')
}

/**
 * 失败回执：人话原因 + 下一步动作。绝不把后端 JSON 整段丢给模型。
 */
export function failureText(what: string, value: unknown, next: string): string {
  const root: any = value && typeof value === 'object' ? value : {}
  const detail: any = root.detail && typeof root.detail === 'object' ? root.detail : root
  const reason = String(detail.message || detail.reason || root.message || root.reason || root.error || '').trim()
  const code = String(detail.code || root.code || '').trim()
  let raw = ''
  try { raw = JSON.stringify(value) } catch { raw = '' }
  const shown = reason || (raw && raw !== '{}' && raw !== 'null' ? raw.slice(0, 180) : '后端没有给出原因')
  const suffix = code && !shown.includes(code) ? '（' + code + '）' : ''
  return what + '：' + shown + suffix + '\n下一步：' + next
}

/**
 * 系统提示词：只引用**本次注册了**的工具。
 *
 * 2026-12-11 审计：旧提示词固定引用 zipx_abort / zipx_read_asset / zipx_update_project_input
 * / zipx_artifacts 等 core 档并不存在的工具，模型会照着去调，然后拿到「工具不存在」。
 * 现在按 available 逐条渲染：有就写，没有就不写，并给出**当前档真的能做**的替代路径。
 */
export function buildSystemPrompt(available: string[]): string {
  const has = (toolName: string) => available.includes(toolName)
  const rules: string[] = []

  rules.push(
    '事实优先：问「做到哪一步 / 能不能做」先 ' + (has('zipx_project_state') ? 'zipx_project_state' : '项目状态工具') +
    (has('zipx_project_state') ? '；要整部片（几集 / 能不能交付）用同一工具 detail="full"' : '') +
    '。读不到就说读不到，不要凭记忆猜。'
  )
  if (has('zipx_preview_action')) {
    rules.push('任何创作动作先 zipx_preview_action：allowed=false 按 reason_human 解释；allowed=null 是「判不了」，不是「不允许」。')
  }
  rules.push('付费动作必须先让用户确认：DSH 批准卡或一次性确认卡都算，模型的 confirm=true 不算。被拒绝或超时，如实说「未执行、没有扣费」，不要重试同一动作。')
  if (has('zipx_confirm_step')) {
    rules.push('推进：preview → zipx_confirm_step(当前步) → zipx_watch_step → zipx_step_result；派发后只说「已派发」。')
    rules.push('只有 preview 的 override_gate_available=true 且用户明确要求跳过质量门禁时，才传 override_gate=true；批准卡/一次性确认卡是唯一的人类确认，被拒绝/超时就说未执行、没有扣费。')
  } else if (has('zipx_chat')) {
    rules.push('推进本档没有结构化入口：把用户原话交给 zipx_chat，并如实说明这一步由对话层执行。')
  }
  if (has('zipx_chat')) {
    rules.push('带条件、带对象、带修改意见的改动：把用户原话逐字交给 zipx_chat，不要改写、不要替它拆参数。')
  }
  if (has('zipx_dispatch')) {
    rules.push('动作与参数已经确定（modify / style_adjust / batch_modify / restart）时用 zipx_dispatch 结构化派发，不要包成自然语言。')
  }
  if (has('zipx_watch_step')) {
    rules.push('完成与否用 zipx_watch_step 看真实状态；超时只说明没等到终态，不等于完成。')
  }
  if (has('zipx_step_result')) {
    rules.push('生成一结束（watch 到终态，或 state 显示 is_complete）必须 zipx_step_result：把摘要、正文节选、媒体数量贴给用户。只说「已完成」不算交付。')
  }
  if (has('zipx_brief') && has('zipx_write')) {
    rules.push('写回：先 zipx_brief 拿契约与 base_version → zipx_write 带 base_version + brief_digest；409 就重读 brief，不要重试旧版本。')
  }
  if (has('zipx_render')) {
    rules.push('单镜重做：zipx_render(action="targets") 拿权威 item_index → quote 报价 → render；不要自己推算下标。')
  }
  if (has('zipx_abort')) {
    rules.push('用户说「停下 / 别做了」：zipx_abort。已发出的付费调用可能仍完成，后续步骤不再继续。')
  } else {
    rules.push('本档没有中止工具：用户要停时，如实说明需要在 ZipX Studio 里停止。')
  }
  if (has('zipx_plan') && has('zipx_approve')) {
    rules.push('多步或自动巡航：zipx_plan(action="propose") 让用户看任务与预算 → 用户同意后 zipx_approve；批准不等于全自动。')
  }
  if (has('zipx_list_projects') && has('zipx_bind_project')) {
    rules.push('没绑定项目：先 zipx_list_projects 让用户挑，再 zipx_bind_project；之后可省略 project_id。')
  }
  if (has('zipx_create_project')) {
    rules.push('建项目必须带 initial_content（故事只读它，不读标题/题材）；剧集要传 episodes，时长传 duration_s。')
  }
  if (has('zipx_update_project_input')) {
    rules.push('未开工（init、没有产物）的项目母本写错：用 zipx_update_project_input 改正，不要新建同名项目。')
  }
  if (has('zipx_update_story_outline')) {
    rules.push('只改剧名/简介/人物表：用 zipx_update_story_outline（不重写正文）；要刷新判决再用 zipx_run_gate。')
  }
  const reads = ['zipx_read_asset', 'zipx_artifacts', 'zipx_events', 'zipx_progress', 'zipx_delivery', 'zipx_cost', 'zipx_task_expert'].filter(has)
  if (reads.length > 0) {
    const names: Record<string, string> = {
      zipx_read_asset: '完整正文 zipx_read_asset',
      zipx_artifacts: '全部媒体 zipx_artifacts',
      zipx_events: '刚才发生了什么 zipx_events',
      zipx_progress: '现在在做什么 zipx_progress',
      zipx_delivery: '交付检查单 zipx_delivery',
      zipx_cost: '费用 zipx_cost',
      zipx_task_expert: '这次是谁写/按什么契约/为什么失败 zipx_task_expert',
    }
    rules.push('更细的读：' + reads.map(name => names[name]).join('；') + '。')
  }
  if (!has('zipx_sign_lock')) {
    rules.push('preview 报 lock_unsigned（锁未签）时：本档没有签锁工具，请用户在 ZipX Studio 里签收该锁。')
  } else {
    rules.push('preview 报 lock_unsigned（锁未签）时：用 zipx_sign_lock 签收该锁（只签名，不生成）。')
  }
  rules.push('一次只做一个写动作；多镜修改拆成多轮；读不到、没派发、判不了，都如实说。')

  const numbered = rules.map((rule, index) => String(index + 1) + ') ' + rule)
  return [
    '用户的影视创作在 ZipX 里（工具前缀 zipx_，本次可用 ' + available.length + ' 个）。',
    ...numbered,
  ].join('\n')
}
