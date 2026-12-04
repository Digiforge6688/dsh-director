/**
 * Presentation projections for the native DSH tool cards.
 *
 * Every projection here is a PURE function of (args, canonical value): no clock,
 * no network, no React. The executor stores the result next to the call, so a
 * replayed session renders the same card offline. Keep each projection small —
 * the model still reads output.render, and only the card reads this.
 */

function asArray(value: any): any[] {
  return Array.isArray(value) ? value : []
}

function text(value: any, max = 240): string {
  if (value === null || value === undefined) return ''
  const raw = typeof value === 'string' ? value : String(value)
  return raw.length > max ? raw.slice(0, max) + '…' : raw
}

/** Rewrite a backend media URL through the Host Range proxy so phones can play it. */
export function mediaProxyUrl(url: any): string {
  const raw = String(url || '')
  if (!raw) return ''
  if (!/^https?:\/\//i.test(raw) && !raw.startsWith('/')) return raw
  return '/zipx-media?u=' + encodeURIComponent(raw)
}

function mediaKind(path: string): 'video' | 'image' | 'audio' | 'other' {
  const lower = path.toLowerCase()
  if (/\.(mp4|webm|mov|mkv)$/.test(lower)) return 'video'
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return 'image'
  if (/\.(mp3|wav|m4a|aac|ogg|oga|opus|flac)$/.test(lower)) return 'audio'
  return 'other'
}

/** Default projection: enough for the generic card to show a compact fact sheet. */
export function metaGeneric(name: string) {
  return (_args: any, value: any) => {
    const bag = value && typeof value === 'object' ? value : {}
    const keys = Object.keys(bag).slice(0, 8)
    const facts: Record<string, string> = {}
    for (const key of keys) {
      const item = bag[key]
      if (item === null || item === undefined) continue
      if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') facts[key] = text(item, 160)
    }
    return { kind: 'generic', tool: name, keys, facts }
  }
}

export function metaState(_args: any, value: any) {
  const cur = value?.current ?? {}
  const gate = value?.gates?.overall ?? 'unchecked'
  const counts = value?.gates?.counts ?? {}
  return {
    kind: 'state',
    project_id: value?.project?.id ?? '',
    title: value?.project?.title ?? '',
    workflow_type: value?.project?.workflow_type ?? '',
    current: {
      step: cur.step ?? '',
      label: cur.label ?? '',
      lifecycle: cur.lifecycle ?? '',
      produced: cur.produced ?? null,
      expected: cur.expected ?? null,
      complete: cur.is_complete === true,
      gaps: cur.has_gaps === true,
      locked: cur.is_locked === true,
      gate_stale: cur.gate_stale === true,
      gate_unverified: cur.gate_unverified === true,
    },
    next_step: value?.next_step ?? '',
    // P0-3/P0-5（2026-11-23）：失败诊断卡 + 母/子项目"该看哪个 scope"。
    failure: value?.failure && typeof value.failure === 'object' ? {
      layer: String(value.failure.layer ?? ''),
      reason: String(value.failure.reason ?? ''),
      fix: String(value.failure.fix ?? ''),
      last_success_at: String(value.failure.last_success_at ?? ''),
      last_success_version: String(value.failure.last_success_version ?? ''),
      credits: value?.failure?.retry_estimate?.credits ?? null,
      credits_kind: String(value?.failure?.retry_estimate?.kind ?? ''),
      blocked: value?.failure?.blind_retry_blocked === true,
      stop_loss: String(value?.failure?.stop_loss?.message ?? ''),
    } : null,
    current_scope: value?.current_scope && typeof value.current_scope === 'object' ? {
      kind: String(value.current_scope.kind ?? ''),
      project_id: String(value.current_scope.project_id ?? ''),
      episode: Number(value.current_scope.episode ?? 0),
      label: String(value.current_scope.label ?? ''),
      note: String(value.current_scope.note ?? ''),
    } : null,
    gate,
    gate_counts: counts,
    // 每步门禁（score/threshold/判词）此前被投影丢掉，状态卡只剩一个 overall 徽章；
    // 2026-11-21 起当前步的分数与判词随状态卡一起给（另附前 12 条供检查）。
    gate_rows: asArray(value?.gates?.gates).slice(0, 12).map((g: any) => ({
      step: String(g?.step ?? ''),
      tier: String(g?.tier ?? ''),
      status: String(g?.status ?? 'unchecked'),
      score: g?.score ?? null,
      threshold: g?.threshold ?? null,
      reasons: asArray(g?.reasons).slice(0, 3).map((r: any) => text(r, 120)),
    })),
    locks_next: String(value?.locks?.next ?? ''),
    locks_unknown: value?.locks?.unknown === true,
    locks_summary: asArray(value?.locks?.locks).slice(0, 4).map((l: any) => ({
      lock: String(l?.lock ?? ''),
      applicable: l?.applicable === true,
      signed: l?.signed === true,
      stale: l?.stale === true,
      subject: String(l?.subject ?? ''),
    })),
    legal_actions: asArray(value?.legal_actions).slice(0, 12),
    legal_actions_human: asArray(value?.legal_actions_human).slice(0, 12),
    next_suggestion: value?.next_suggestion ?? null,
    recent_events: asArray(value?.recent_events).slice(-8).map((e: any) => ({
      type: e?.type ?? e?.event_type ?? '',
      summary: text(e?.summary ?? e?.title ?? '', 160),
      step: e?.step ?? '',
      at: e?.at ?? e?.created_at ?? '',
    })),
  }
}

export function metaPreview(args: any, value: any) {
  const cost = value?.cost_estimate ?? {}
  return {
    kind: 'preview',
    project_id: args?.project_id ?? '',
    action: args?.action ?? '',
    allowed: value?.allowed === true ? true : value?.allowed === false ? false : null,
    reason: text(value?.reason_human ?? value?.reason ?? '', 400),
    gate: value?.gate ?? '',
    paid: cost?.paid === true,
    credits: cost?.credits ?? cost?.estimated_credits ?? cost?.amount ?? null,
    // 报价种类（D）：quote / precheck_threshold / unknown。原样搬运后端口径。
    cost_kind: String(cost?.estimate_kind ?? cost?.kind ?? (cost?.paid === true ? 'unknown' : 'free')),
    step: String(args?.action_params?.step ?? args?.step ?? ''),
    currency: cost?.currency ?? 'credits',
    note: text(cost?.note ?? '', 240),
    downstream: asArray(value?.downstream_impact).slice(0, 12),
    alternatives: asArray(value?.alternatives).slice(0, 6).map((a: any) => ({
      action: a?.action ?? '',
      label: text(a?.label ?? a?.human ?? '', 80),
    })),
    blockers: asArray(value?.blockers).slice(0, 6).map((b: any) => text(b?.message ?? b?.reason ?? b, 200)),
  }
}

export function metaDispatch(tool: string) {
  return (args: any, value: any) => ({
    kind: 'dispatch',
    tool,
    project_id: args?.project_id ?? value?.project_id ?? '',
    action: args?.action ?? args?.step ?? args?.step_type ?? '',
    state: value?.state ?? value?.status ?? (value?.advanced === true ? 'advanced' : ''),
    pipeline_fired: value?.pipeline_fired === true,
    advanced: value?.advanced === true ? true : value?.advanced === false ? false : null,
    current_step: value?.current_step ?? '',
    lifecycle: value?.lifecycle ?? '',
    job_id: value?.job_id ?? '',
    reply: text(value?.reply ?? value?.message ?? value?.reason ?? '', 400),
  })
}

export function metaWatch(args: any, value: any) {
  const preview = value?.preview && typeof value.preview === 'object' ? value.preview : null
  return {
    kind: 'watch',
    project_id: args?.project_id ?? '',
    step: args?.step ?? '',
    mode: value?.mode ?? (value?.job_id ? 'background' : 'blocking'),
    job_id: value?.job_id ?? '',
    note: text(value?.note ?? '', 300),
    timed_out: value?.timed_out === true,
    current_step: value?.current_step ?? '',
    lifecycle: value?.lifecycle ?? '',
    produced: value?.produced ?? null,
    expected: value?.expected ?? null,
    complete: value?.is_complete === true,
    locked: value?.is_locked === true,
    gate: value?.gates ?? 'unchecked',
    // 2026-11-17：完成时的产物预览（阻塞模式 / job_output 里读到的结果）。
    preview: preview ? {
      label: preview.label ?? '',
      updated_at: preview.updated_at ?? '',
      summary: text(preview.summary ?? '', 200),
      gate: preview.gate ?? 'unchecked',
      score: preview.score ?? null,
      threshold: preview.threshold ?? null,
      excerpt: text(preview.excerpt ?? '', 600),
      media_count: preview.media_count ?? 0,
      media: asArray(preview.media).slice(0, 4).map((m: any) => ({
        label: text(m?.label ?? '', 80),
        kind: m?.kind || mediaKind(String(m?.url ?? '')),
        url: mediaProxyUrl(m?.url ?? ''),
      })),
    } : null,
  }
}

export function metaArtifacts(args: any, value: any) {
  const out = value?.output && typeof value.output === 'object' ? value.output : {}
  const steps = Object.keys(out).map((step) => {
    const item = out[step] ?? {}
    const urls = item.media_urls && typeof item.media_urls === 'object' ? item.media_urls : {}
    return {
      step,
      status: item.status ?? '',
      summary: text(item.summary ?? item.note ?? '', 220),
      media: Object.keys(urls).slice(0, 24).map((path) => ({
        path,
        kind: mediaKind(path),
        url: mediaProxyUrl(urls[path]),
      })),
    }
  })
  return {
    kind: 'artifacts',
    project_id: args?.project_id ?? value?.project_id ?? '',
    steps_filter: args?.steps ?? '',
    steps,
  }
}

export function metaResult(args: any, value: any) {
  const counts = value?.counts && typeof value.counts === 'object' ? value.counts : {}
  const gate = value?.gate && typeof value.gate === 'object' ? value.gate : null
  return {
    kind: 'result',
    project_id: value?.project_id ?? args?.project_id ?? '',
    step: value?.step ?? args?.step ?? '',
    label: value?.label ?? '',
    status: value?.status ?? '',
    updated_at: value?.updated_at ?? '',
    summary: text(value?.summary ?? '', 300),
    has_content: value?.has_content === true,
    text: text(value?.text ?? '', 2600),
    text_source: value?.text_source ?? '',
    text_chars: value?.text_chars ?? null,
    truncated: value?.truncated === true,
    version: value?.version ?? null,
    counts,
    gate: gate ? {
      overall: gate.overall ?? 'unchecked',
      score: gate.score ?? null,
      threshold: gate.threshold ?? null,
      note: text(gate.note ?? '', 160),
      summary: text(gate.summary ?? '', 400),
      reasons: asArray(gate.reasons).slice(0, 3).map((r: any) => text(r, 200)),
      // 每层判决（pregen / in_step / delivery）：只给 worst 徽章时「为什么没过」又藏回库里。
      rows: asArray(gate.rows).slice(0, 6).map((row: any) => ({
        tier: String(row?.tier ?? ''),
        status: String(row?.status ?? 'unchecked'),
        score: row?.score ?? null,
        threshold: row?.threshold ?? null,
        reasons: asArray(row?.reasons).slice(0, 2).map((r: any) => text(r, 160)),
      })),
    } : null,
    media_total: value?.media_total ?? 0,
    media: asArray(value?.media).slice(0, 8).map((item: any) => ({
      path: item?.path ?? '',
      kind: item?.kind || mediaKind(String(item?.path ?? '')),
      label: text(item?.label ?? '', 90),
      url: mediaProxyUrl(item?.url ?? ''),
    })),
    empty_reason: text(value?.empty_reason ?? '', 200),
    contracts: asArray(value?.contracts).slice(0, 8).map((row: any) => ({
      key: String(row?.key ?? ''),
      label: text(typeof row?.label === 'object' ? (row.label?.zh || row.label?.en || '') : (row?.label ?? ''), 80),
      status: String(row?.status ?? 'unchecked'),
      summary: text(row?.summary ?? '', 160),
    })),
    review: (() => {
      const review = value?.review && typeof value.review === 'object' ? value.review : {}
      const cues = asArray(review.cues).slice(0, 12).map((cue: any) => ({
        id: String(cue?.id ?? cue?.event_id ?? ''),
        speaker: text(cue?.speaker ?? '', 40),
        text: text(cue?.text ?? '', 160),
        source: text(cue?.source ?? '', 40),
        space: text(cue?.space ?? '', 40),
        start_s: cue?.start_s ?? null,
      }))
      return {
        cues,
        cue_total: Number(review.cue_total ?? cues.length) || cues.length,
        cue_source: String(review.cue_source ?? ''),
        director_source: text(review.director_source ?? '', 40),
      }
    })(),
  }
}

/** zipx_read_asset 的卡片投影：value 是原始资产（content 可能是任意结构）。 */
export function metaAsset(args: any, value: any) {
  // 正文来自后端 full_text（唯一读模型）；这里不再自己猜字段（旧实现与 step_result
  // 各有一份取法，脚本/分镜会得到两个不同答案）。
  const body = String(value?.text ?? '')
  return {
    kind: 'result',
    project_id: value?.project_id ?? args?.project_id ?? '',
    step: value?.step ?? args?.step ?? '',
    label: '',
    status: value?.status ?? '',
    updated_at: value?.updated_at ?? '',
    summary: value?.text_truncated === true ? ('全文 ' + (value?.text_chars ?? '?') + ' 字符（已截断）') : '',
    has_content: value?.content !== null && value?.content !== undefined,
    text: text(body, 2400),
    text_source: value?.text_source ?? '',
    text_chars: value?.text_chars ?? null,
    truncated: value?.text_truncated === true,
    counts: {},
    gate: null,
    media_total: 0,
    media: [],
    empty_reason: value?.content == null ? '这一步还没有产物。' : '',
  }
}

export function metaCost(args: any, value: any) {
  return {
    kind: 'cost',
    project_id: args?.project_id ?? value?.project_id ?? '',
    step: args?.step ?? '',
    balance: value?.balance ?? null,
    estimate: value?.estimate_calls ?? null,
    estimate_kind: value?.estimate_kind ?? '',
    estimate_source: value?.estimate_source ?? '',
    currency: value?.currency ?? 'credits',
    affordable: value?.affordable === true ? true : value?.affordable === false ? false : null,
    note: text(value?.note ?? '', 240),
    breakdown: asArray(value?.breakdown ?? value?.items).slice(0, 8).map((it: any) => ({
      label: text(it?.label ?? it?.name ?? '', 80),
      credits: it?.credits ?? it?.amount ?? null,
    })),
  }
}

export function metaDelivery(args: any, value: any) {
  const counts = value?.counts ?? {}
  return {
    kind: 'delivery',
    project_id: args?.project_id ?? value?.project_id ?? '',
    has_compose: value?.has_compose === true,
    release_ok: value?.release_ok === true ? true : value?.release_ok === false ? false : null,
    counts: {
      pass: counts.pass ?? 0,
      warn: counts.warn ?? 0,
      fail: counts.fail ?? 0,
      pending: counts.pending ?? 0,
    },
    checklist: asArray(value?.checklist).slice(0, 24).map((it: any) => ({
      key: it?.key ?? '',
      label: text(it?.label ?? it?.key ?? '', 100),
      status: it?.status ?? 'pending',
      note: text(it?.note ?? it?.value ?? '', 260),
    })),
    media_url: mediaProxyUrl(value?.media_url ?? ''),
    video_path: value?.video_path ?? '',
    checked_at: value?.checked_at ?? '',
    // F1 六项证据（时长/响度/黑帧/字幕/剪辑同源/连续性）：与 Studio compose 同源。
    evidence: asArray(value?.evidence).slice(0, 8).map((row: any) => ({
      id: String(row?.id ?? ''),
      label: typeof row?.label === 'string' ? row.label
        : String(row?.label?.en ?? row?.label?.zh ?? row?.id ?? ''),
      state: String(row?.state ?? 'unchecked'),
      value: text(row?.value ?? '', 60),
      detail: text(row?.detail ?? '', 180),
    })),
  }
}

export function metaLocks(args: any, value: any) {
  const locks = value?.locks && typeof value.locks === 'object' ? value.locks : {}
  return {
    kind: 'locks',
    project_id: args?.project_id ?? '',
    all_signed: value?.all_signed === true,
    locks: Object.keys(locks).map((key) => ({
      key,
      signed: locks[key]?.signed === true,
      // available 是旧字段（后端 = applicable）；两个都带上，前端读哪个都不会误显示。
      available: locks[key]?.available === true || locks[key]?.applicable === true,
      applicable: locks[key]?.applicable !== false,
      stale: locks[key]?.stale === true,
      subject: String(locks[key]?.subject ?? ''),
      blockers: asArray(locks[key]?.blockers).slice(0, 2).map((b: any) => text(b, 120)),
      can_sign: locks[key]?.can_sign === true,
      signed_at: locks[key]?.signed_at ?? '',
      note: text(locks[key]?.note ?? '', 160),
    })),
  }
}

export function metaRefineTargets(_args: any, value: any) {
  const steps = value?.steps && typeof value.steps === "object" ? value.steps : {}
  const rows = Object.keys(steps).map((step) => {
    const entry: any = (steps as any)[step] ?? {}
    const targets = asArray(entry.targets)
    return {
      step,
      count: targets.length,
      note: text(entry.note ?? "", 140),
      items: targets.slice(0, 12).map((t: any) => ({
        item_index: t.item_index ?? null,
        label: text(t.label ?? "", 80),
        scene: t.scene ?? null,
        shot: t.shot ?? null,
        cue_type: String(t.cue_type ?? ""),
        failed: t.failed === true,
      })),
    }
  })
  return {
    kind: "refine_targets",
    project_id: value?.project_id ?? "",
    total: value?.total ?? 0,
    truncated: value?.truncated === true,
    steps: rows,
  }
}

export function metaRepairList(_args: any, value: any) {
  return {
    kind: "repair_list",
    project_id: value?.project_id ?? "",
    count: value?.count ?? asArray(value?.attempts).length,
    canonical_drift: value?.canonical?.drift === true,
    attempts: asArray(value?.attempts).slice(0, 24).map((a: any) => ({
      id: String(a?.id ?? ""),
      step: String(a?.step ?? ""),
      unit: text(a?.unit_label || a?.unit_ref || "", 120),
      version: a?.version ?? null,
      decision: String(a?.decision ?? ""),
      reason: text(a?.reason_code ?? "", 80),
      at: String(a?.created_at ?? "").slice(0, 19),
      instruction: text(a?.instruction ?? "", 160),
      // 可行动作由后端派生（repair_actions.available_actions），卡片只渲染：
      // 之前是卡片按 decision 前缀猜，rolled_back 的行会点出一个必定失败的按钮。
      actions: asArray(a?.actions).map((x: any) => String(x ?? "")).filter(Boolean),
    })),
  }
}
/** 项目卡（R4 §6.3）：overview → 海报/标题/形态/集数/14 段状态条/预算/下一步。 */
export function metaOverview(_args: any, value: any) {
  const project = value?.project ?? {}
  const state = value?.state ?? {}
  const cur = state?.current ?? {}
  const stages = asArray(value?.stages).slice(0, 14).map((s: any) => ({
    id: String(s?.id ?? ''),
    label: String(s?.label ?? ''),
    act: s?.act ?? null,
    state: String(s?.state ?? 'not_started'),
    gate: {
      state: String(s?.gate?.state ?? 'unchecked'),
      score: s?.gate?.score ?? null,
      threshold: s?.gate?.threshold ?? null,
    },
  }))
  const nextStep = String(state?.next_step ?? '')
  const nextRow = stages.find((row: any) => row.id === nextStep)
  const episodes = Array.isArray(value?.episodes)
    ? value.episodes.slice(0, 12).map((e: any) => ({
      id: String(e?.id ?? ''),
      episode_number: e?.episode_number ?? null,
      title: String(e?.title ?? ''),
      current_step: String(e?.current_step ?? ''),
    }))
    : (value?.episodes === null ? null : [])
  return {
    kind: 'project_card',
    project: {
      id: String(project?.id ?? ''),
      title: String(project?.title ?? ''),
      workflow_type: String(project?.workflow_type ?? ''),
      current_step: String(project?.current_step ?? cur?.step ?? ''),
      poster_url: String(project?.poster_url ?? project?.cover_url ?? ''),
    },
    form: value?.form ?? { kind: 'unknown' },
    episodes,
    budget: {
      balance: value?.budget?.balance ?? null,
      byok: value?.budget?.byok ?? null,
      note: text(value?.budget?.note ?? '', 200),
    },
    stages,
    current: {
      step: String(cur?.step ?? ''),
      label: String(cur?.label ?? ''),
      lifecycle: String(cur?.lifecycle ?? ''),
      is_complete: cur?.is_complete === true,
      produced: cur?.produced ?? null,
      expected: cur?.expected ?? null,
      gate_failed: cur?.gate_failed === true,
    },
    next_step: nextStep,
    next_label: nextRow ? nextRow.label : '',
    next_suggestion: state?.next_suggestion ?? null,
    delivery: value?.delivery ? {
      has_compose: value.delivery.has_compose === true,
      release_ok: value.delivery.release_ok === true ? true : value.delivery.release_ok === false ? false : null,
    } : null,
  }
}

/** 任务轨迹卡：本轮动作/付费/用时 + 最近动作行（只搬运 turn report 与 activities）。 */
export function metaTrail(args: any, value: any) {
  const report = value?.report && typeof value.report === 'object' ? value.report : {}
  const activities = asArray(value?.activities).slice(-12).map((a: any) => ({
    kind: String(a?.kind ?? ''),
    title: text(a?.title ?? a?.kind ?? '', 160),
    status: String(a?.status ?? 'info'),
    at: String(a?.created_at ?? a?.at ?? ''),
  }))
  return {
    kind: 'trail',
    project_id: String(value?.project_id ?? args?.project_id ?? ''),
    step: String(args?.step ?? ''),
    state: String(value?.state ?? ''),
    pipeline_fired: value?.pipeline_fired === true,
    reply: text(value?.reply ?? '', 400),
    duration_s: report?.duration_s ?? null,
    actions: asArray(report?.action_types).map((x: any) => String(x ?? '')).filter(Boolean),
    // 后端口径只有动作类型；付费次数由卡片按动作码计数（null=未给，不代表 0）。
    paid_count: report?.paid_count ?? null,
    activities,
    created_at: value?.created_at ?? '',
    settled_at: value?.settled_at ?? '',
  }
}

/** 任务专家卡：失败时落成失败卡（哪一层/原因/最便宜修法/重试价）。 */
export function metaTaskExpert(args: any, value: any) {
  const inst = value?.instance ?? null
  const failures = asArray(value?.failures)
  return {
    kind: 'task_expert',
    project_id: String(args?.project_id ?? ''),
    step: String(inst?.step ?? args?.step ?? ''),
    instance: inst ? {
      id: String(inst.id ?? ''),
      status: String(inst.status ?? ''),
      step: String(inst.step ?? ''),
      expert_key: String(inst.expert_key ?? ''),
      task_type: String(inst.task_type ?? ''),
      version: inst.version ?? null,
      contract_digest: String(inst.contract_digest ?? ''),
      prompt_digest: String(inst.prompt_digest ?? ''),
    } : null,
    failures: failures.slice(0, 3).map((f: any) => ({
      stage: String(f?.stage ?? ''),
      step: String(f?.step ?? ''),
      error: text(f?.error ?? f?.reason ?? '', 300),
      cost_credits: f?.cost_credits ?? null,
    })),
    runs: asArray(value?.runs).slice(0, 5).map((r: any) => ({
      outcome: String(r?.outcome ?? ''),
      artifact_id: String(r?.artifact_id ?? ''),
      gate_id: String(r?.gate_id ?? ''),
      cost_credits: r?.cost_credits ?? null,
    })),
    metrics: value?.metrics ?? null,
  }
}

export function metaProjects(_args: any, value: any) {
  const items = asArray(value?.items)
  return {
    kind: 'projects',
    total: value?.total ?? items.length,
    page: value?.page ?? 1,
    items: items.slice(0, 30).map((it: any) => ({
      id: it?.id ?? '',
      title: it?.title ?? '',
      current_step: it?.current_step ?? '',
      gates: it?.gates ?? 'unknown',
      updated_at: it?.updated_at ?? '',
      cover: mediaProxyUrl(it?.cover_url ?? it?.cover ?? ''),
    })),
  }
}

export function metaBind(args: any, value: any) {
  return {
    kind: 'bind',
    project_id: value?.project_id ?? args?.project_id ?? '',
    session_id: value?.session_id ?? '',
    rebound: value?.rebound === true,
    note: text(value?.note ?? '', 260),
  }
}

export function metaConnect(_args: any, value: any) {
  return {
    kind: 'connect',
    channel_state: value?.channel_state ?? 'unknown',
    channels: asArray(value?.channels).slice(0, 8),
    account: value?.account ?? '',
    device: value?.device ?? '',
    expires_at: value?.expires_at ?? '',
    write_mode: value?.write_mode ?? '',
    tools: value?.dsh_tools ?? null,
  }
}
