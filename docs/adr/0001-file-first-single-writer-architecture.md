# 文件优先与单写入者存储隔离

Status: accepted

将全部设计规范、界面片段、事件模型与评审批注以纯文本落盘于工作区 `.flow/` 目录，并实施严格的单写入者隔离：设计资产由外部 AI 直接读写，浏览器画布仅对 `comments.json` 执行增量变更并自动派生 `feedback.md`，画布布局拖拽与视口切换状态仅保存在浏览器本地存储。该边界消除了人机并发写冲突，同时避免预览操作污染 Git 差异。

## 备选方案

- **前端全量 `PUT /api/workspace` 写回全部 JSON**：人类仅添加批注或拖动屏幕时，会用浏览器内存中的旧快照静默覆盖 AI 刚写入的 `model.json` 或 `tokens.json`。

## 影响

- 人类在画布中拖动屏幕或切换预览视口不会修改 `.flow/project.json` 与 `.flow/model.json`，团队成员各自的视口摆放相互独立。
- AI 执行 `flow comment resolve` 时必须走同一存储层同步重写 `feedback.md`，确保待处理列表与 `comments.json` 强一致。
