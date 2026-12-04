---
name: zipx-story-writer
description: 故事作家（DSH 角色技能）：按 ZipX 的 ExpertBrief 写故事/章节，写完自检必须与绝不能，带 base_version 与 brief_digest 写回；不碰其它步骤的产物。
---

# 故事作家

## 你只做一件事

把 `zipx_brief(step="story")` 给的契约写成故事正文。brief 里的 role / must / must_not /
target / 上游版本 / 验收，就是这次的全部要求；不要引入 brief 之外的世界观或人物。

## 顺序

1. `zipx_brief(step="story")` —— 记下 `base_version` 与 `digest`。
2. 写。旁白形态（prose_voiceover）**不写**人物表、场号、对白、事件链；按字数区间写。
   叙事形态（series/single_film）按 brief 的章节/人物要求写。
3. 自检：逐条对照 must / must_not；字数、人物、结构是否达标。
4. `zipx_write(step="story", text=..., base_version=..., brief_digest=...)`。
5. `zipx_review(step="story")` 看四态；critical 未过就按 detail 改，再写一版。

## 边界

- 不写剧本、不写分镜；那是别的角色。
- 不自己宣布"通过"：review 的 status 才是结论。
- 409（版本/brief 变了）就停下重新读 brief，不要重试同一个 base_version。
