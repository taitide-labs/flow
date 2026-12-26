# Flow

面向人机协作的视觉化需求对齐、响应式原型与 Event Modeling 画布。

Flow 将产品需求、可交互 HTML 原型、设计令牌、领域事件模型与评审批注全部沉淀在项目根目录的 `.flow/` 纯文本目录中：AI 负责生成与迭代设计资产，人类在本地浏览器画布中按需切换三端视口体验原型、分步推演事件流并留下精准锚定批注。

## 特性

- **三平台与按需响应式视口**：以 `platform`（`web`、`mobile`、`desktop`）、`viewports`（`phone`、`tablet`、`laptop`、`wide`）与 `layout`（`app`、`page`）正交描述屏幕，画布自动匹配设备外壳与高度模式。
- **沙盒隔离与默认 Tailwind CSS**：每个屏幕运行在独立的 `sandbox="allow-scripts"` iframe 中，自动注入 Tailwind CSS v4 CDN 与 `.flow/tokens.json` 映射的主题令牌。
- **界面与 Event Modeling 双向联动**：通过 `data-flow-id`、`data-flow-command`、`data-flow-view` 将界面元素与四层事件建模泳道连线，支持流程透视与分步推演。
- **单写入者与高信噪比 AX 反馈**：画布仅增量写入 `.flow/comments.json` 并派生 `.flow/feedback.md`，每条意见附带隐藏 HTML 注释锚点供 AI 精准定位。
- **零侵入 CLI 与轻量 Skill**：兼容 Node.js 与 Bun，无需污染业务仓库依赖。

## 快速开始

在任意项目根目录中初始化并启动画布：

```bash
bunx @taitide/flow init --name "My App"
bunx @taitide/flow dev
```

使用 Node.js 同样可用：

```bash
npx @taitide/flow init --name "My App"
npx @taitide/flow dev
```

安装配套 Agent Skill 到当前项目：

```bash
bunx @taitide/flow skill install
```

## 常用命令

```bash
flow init [--name "<name>"] [--force]
flow dev [--port 4170] [--no-open]
flow validate [--json]
flow status [--json]
flow comments [--open] [--json]
flow comment resolve <id> --reply "<说明>"
flow context [--json]
flow skill path
flow skill install [--dir <path>]
```

## 架构决策

关键架构取舍记录在 [docs/adr/](./docs/adr/)。

## 许可

[MIT](./LICENSE)
