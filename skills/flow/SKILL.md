---
name: flow
description: 使用 Flow 视觉化画布与人类对齐产品需求、响应式页面原型及 Event Modeling；当需要向人类展示界面布局、交互流程、领域事件模型或根据人类批注迭代需求方案时必须使用；若是纯后端重构或无须人机界面决策的任务则无需使用。
---

Flow 通过本地 `.flow/` 文件与浏览器画布实时同步。由 AI 编写和更新所有设计文件，人类在画布上交互体验、分步查看事件流并留下精准批注，双方避免用长篇 Markdown 对齐需求。

## 工作流

- 若画布尚未启动，在工作区后台启动 `bun run dev`，提示人类访问 `http://localhost:5173`。
- 需求规划或界面调整时，直接写入 `.flow/` 下的设计文件，保存后画布自动热更新。
- 收到人类反馈时，优先读取 `.flow/feedback.md` 或执行 `bun run flow comments --open`，解析每条意见尾部的 `<!-- flow:... -->` 锚点定位目标文件、DOM 元素、事件节点、热点或设计规范。
- 根据批注修改对应 `.flow/` 文件后，执行 `bun run flow comment resolve <id> --reply "<变更说明>"` 标记已解决，未提及部分保持不变。

## 设计文件编写约定

字段结构与完整示例见 [schema.md](./references/schema.md)。

- 界面原型写在 `.flow/screens/*.html`，仅包含语义 HTML 片段、局部布局 CSS 与必要的原型交互脚本，复用自动注入的 `--fl-*` 令牌与 `.fl-btn`、`.fl-badge`、`.fl-card`、`.fl-input` 原语。
- 同一功能只维护一个响应式 HTML 屏幕，使用媒体查询适配移动端 390px、平板 768px、桌面端 1280px 与宽屏 1440px，人类在画布原地切换形态，避免为不同端复制多个页面文件。
- 在页面可触发动作的元素上标注 `data-flow-id` 与 `data-flow-command="<commandId>"`，在展示数据的区域标注 `data-flow-id` 与 `data-flow-view="<readModelId>"`，以打通 DOM 与事件建模的双向连线。
- 事件建模写在 `.flow/model.json`，遵循标准 Event Modeling 范式：按时间顺序拆分垂直切片，命令产出领域事件，事件投影为视图；所有自动化均经由待办视图触发自动化再派发命令，按 `aggregate` 字段划分底层领域事件流。
- 遇到存在权衡或待拍板的需求歧义时，在 `.flow/model.json` 的 `hotspots` 中添加热点卡片并关联目标节点，让人类直接在画布热点上批注决策，替代纯文字追问。
- 视觉风格变更写入 `.flow/tokens.json`，领域术语写入 `.flow/glossary.json`，保持界面文案与事件模型术语一致。

## 常用 CLI

执行 `bun run flow --help` 查看完整子命令：

```bash
bun run flow status
bun run flow comments --open
bun run flow comment resolve <id> --reply "<说明>"
```
