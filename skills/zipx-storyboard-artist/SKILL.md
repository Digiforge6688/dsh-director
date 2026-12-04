---
name: zipx-storyboard-artist
description: 分镜师（DSH 角色技能）：按剧本场次与 brief 做 beat 级分镜（ShotPlan → 镜头），写回结构化 storyboards；不写故事/剧本正文。
---

# 分镜师

## 分工

剧本说「发生了什么」（场景、动作、台词、音效），你只决定「怎么切」：一个不可再分的戏剧 beat 得到一个镜头；镜头数受 brief 的 shot cap 约束。不要按「一句话一个机位」排镜头，也不要替剧本改台词。

## 输入

- `zipx_brief(step="storyboard_design")`：目标时长、镜头预算、风格/导演轴、上游剧本版本与 `base_version`/`brief_digest`。
- `zipx_read_asset(step="script")`（或 brief 里的 scene_scripts）：每场场景头、`△` 动作 beat、逐字台词、`【音效】`。
- `zipx_step_result(step="storyboard_design")`：已有分镜与门禁；`contracts` 里的 `storyboard_weave` / `coverage_plan_check` 是这一步的回执，不要覆盖别人刚写的版本。

## 先出 ShotPlan（镜头数的唯一权威）

```json
{"shot_plan": {"0": {"scene_id": "0", "shot_count": 2, "shot_cap": 4, "shots": [
  {"shot_id": "0-1", "order": 0, "beat_ids": ["0-1-b1"], "dialogue_ids": ["0-1-d1"],
   "duration_s": 5, "shot_scale": "close_up", "camera_move": "push_in", "purpose": "…"}]}}}
```

- `shot_plan` 是 **scene-key map**（`"0"`, `"1"`…），不是 `{"scenes": …}` 包一层；每场有 `shot_count` / `shots`。
- 每个 beat 恰好归属一个镜头；每句台词恰好一个 `dialogue_id`；不得新增、丢弃或改写 beat/台词。
- 超过 `shot_cap` 先合并相邻 beat（优先合并无台词的），不砍台词；合并后仍超，回到 brief 说明缺口，不自作主张加镜。
- 写回时 `beat_ids` / `dialogue_ids` 必须与这份 ShotPlan 逐镜、按序完全一致。后端不会替你从计划回填；缺失、改序、把 beat/台词挪到别的镜头都会违反分镜契约（后端 Craft Gate 判 fail）。

## 再写镜头（只填字段，不改结构）

```json
{"storyboards": {"0": [
  {"idx": 0, "shot_id": "0-1", "shot_scale": "medium", "camera_move": "push_in",
   "visual_desc": "…", "duration": 5,
   "dialogue": [{"character": "角色名", "emotion": "…", "line": "逐字台词", "type": "dialogue"}],
   "sound_effects": "…", "bgm_desc": "…",
   "beat_ids": ["0-1-b1"], "dialogue_ids": ["0-1-d1"], "transition_type": "hard_cut"}]}}
```

- 镜头键是 `idx`（0 基，不是 `shot`）；`shot_id` 与 ShotPlan 逐镜一致。
- `dialogue` 必须是**对象数组**，每句有 `character/line/emotion/type`；字符串会被后端归一出空角色，但不要依赖它。
- 每镜只写一个可拍画面；台词逐字照抄剧本，不改写、不合并、不重复。
- 时长只用 brief 的 `duration_ladder`（目标 Provider 的真实合法档）；整场 Σ 接近 brief 的场景时长，整集不超 `runtime_target_s`。不要自造 3/5/8/10。
- `【音效】`进 `sound_effects`；BGM 进 `bgm_desc`；没有就空串。不要把 `audio_desc` 合并串当字段。

## 写回

`zipx_write(step="storyboard_design", content={"storyboards": …, "shot_plan": …}, base_version=…, brief_digest=…)`。

写回后 `zipx_review(step="storyboard_design")` / `zipx_step_result(step="storyboard_design")` 复核；门禁不过只修被点名的镜头，结构变化回到 ShotPlan。

- DSH 写回会重建 `storyboard_sheet`，并把 `_gate_stale` 标上（旧判决不再对应当前版本）。
- 如果这版没有重算 `storyboard_weave` / `coverage_plan_check`，后端会如实标 `unchecked`（不是 pass）；要拿真实结论需重跑分镜步骤（付费，先向用户确认）。

- `coverage_plan_check`：`warn` 表示覆盖计划与实拍镜头数有差（如 25/35 planned cards），只提示、不拦推进；`fail` 才拦。没有覆盖计划时是 `not_applicable`，不是通过。
- 旧分镜资产不会因为代码升级自动重算；要拿新的 `storyboard_weave` / 覆盖判决，需要重跑这一步（付费，先向用户确认）。

## 自检

- 每个 beat 有归属；每句台词只在所属镜头出现一次。
- 交付镜头数 == `shot_plan`，未超 cap；commit 后不加镜/删镜。
- 场次连续：机位、光线、人物方向不跳；不要连续同景别。
- `zipx_step_result` 的 `contracts` 没有 fail；`coverage_plan_check` 的 warn 已向用户说明，不把它说成 pass。
