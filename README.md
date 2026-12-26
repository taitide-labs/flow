# Flow

面向人机协作的视觉化需求对齐、响应式原型与 Event Modeling 静态画布编译器。

Flow 将产品需求、可交互 HTML 原型、设计令牌、领域事件模型与领域词典沉淀在项目根目录 `.flow/` 纯文本目录中，编译为单个自包含静态 HTML 画布。AI 负责编写与迭代 `.flow/`，人类在浏览器打开画布按平台与视口体验原型、推演事件流，并一键导出锚定 Markdown 反馈交回 AI。

## 特性

- **单文件静态编译**：`flow build` 将 `.flow/` 编译为独立的 `.flow/index.html`，双击直开或静态托管分享，零常驻服务与端口依赖。
- **渐进式单平台画布与正交视口**：主画布每次聚焦单个平台（`web`、`mobile`、`desktop`）及其配套事件流，多平台按需在顶栏切换；单屏内按声明的 `viewports`（`phone`、`tablet`、`laptop`、`wide`）与 `layout`（`app`、`page`）验证响应式布局。
- **沙盒隔离与默认 Tailwind CSS**：每个屏幕运行在独立的 `sandbox="allow-scripts"` iframe 内，自动注入 Tailwind CSS v4 CDN 与 `.flow/tokens.json` 映射的主题令牌。
- **精准单向因果联动**：通过 `data-flow-id`、`data-flow-command`、`data-flow-view` 打通界面元素与四层 Event Modeling 泳道，悬停单元素精准聚焦下游因果链，支持分步推演与热点拍板。
- **高信噪比 Markdown 反馈导出**：在浏览器内对 DOM 元素、事件节点、热点或设计规范留批注，一键复制携带隐藏锚点的 Markdown 直接贴回 AI 对话。

## 快速开始

在任意项目根目录中初始化并编译打开画布：

```bash
bunx @taitide/flow init --name "My App"
bunx @taitide/flow open
```

使用 Node.js 同样可用：

```bash
npx @taitide/flow init --name "My App"
npx @taitide/flow open
```

安装配套 Agent Skill 到当前项目：

```bash
bunx @taitide/flow skill install
```

## 命令

```bash
flow init [--name "<name>"] [--force]
flow validate [--json]
flow build [--out <file>] [--open]
flow open [--out <file>]
flow skill path
flow skill install [--dir <path>]
```

## 架构决策

关键架构取舍记录在 [docs/adr/](./docs/adr/)。

## 许可

[MIT](./LICENSE)
