---
name: flow
description: 使用 Flow 视觉化画布对齐产品需求、响应式页面原型与 Event Modeling；当需要向人类展示界面布局、交互流程、领域事件模型或根据人类评审反馈迭代需求方案时必须使用；若是纯后端重构或无须人机界面决策的任务则无需使用。
---

Flow 将项目根目录 `.flow/` 中的纯文本设计资产编译为单个自包含静态画布页面 `.flow/index.html`。AI 编写与迭代 `.flow/` 文件并通过 CLI 校验编译，人类直接在浏览器打开画布按平台与视口体验原型、推演事件流，并将导出的 Markdown 评审意见粘贴回对话。

## 命令入口

优先使用已安装的 `flow` 命令；若未全局安装，使用 `bunx @taitide/flow`（无 Bun 时使用 `npx @taitide/flow`）。执行 `--help` 查看完整子命令。

## 工作流

- 若当前工作区尚无 `.flow/` 目录，执行 `flow init --name "<项目名>"` 初始化目录。
- 根据人类需求编写或更新 `.flow/` 下的屏幕原型、设计令牌、事件模型与领域词典。
- 执行 `flow validate` 确认全部 Schema、引用与 DOM 绑定零报错。
- 执行 `flow build` 编译生成 `.flow/index.html`（需要直接为人类打开时执行 `flow open`），并将产物路径告知人类查看评审。
- 收到人类粘贴的 Markdown 反馈时，解析每条意见尾部的 `<!-- flow:... -->` 锚点定位对应文件、DOM 元素、事件节点、热点或设计规范，完成修改后重新执行 `flow validate` 与 `flow build`。

## 设计文件编写约定

完整字段结构与示例见 [schema.md](./references/schema.md)。

- 界面原型写在 `.flow/screens/*.html`，仅编写语义 HTML 片段与必要的原型交互脚本。画布默认注入 Tailwind CSS v4 与基于 `.flow/tokens.json` 映射的主题令牌类（如 `bg-bg`、`bg-surface`、`border-border`、`text-ink`、`text-muted`、`bg-accent`）及 `.fl-btn`、`.fl-badge`、`.fl-card`、`.fl-input` 原语。
- 在 `.flow/project.json` 中按本次需求涉及的平台为每个屏幕配置 `platform`（`web`、`mobile`、`desktop`）、`layout`（固定视口 `app` 或自适应长页 `page`）以及所需 `viewports`（`phone`、`tablet`、`laptop`、`wide`）。画布每次仅呈现单个选中平台及其配套事件流，支持多平台时各平台坐标独立从左侧排布即可；单平台内通过 Tailwind 响应式前缀适配声明的 `viewports`。
- 在可触发动作的元素上标注 `data-flow-id` 与 `data-flow-command="<commandId>"`，在展示投影数据的区域标注 `data-flow-id` 与 `data-flow-view="<readModelId>"`，并在 `.flow/model.json` 对应节点的 `domBindings` 中成对登记（`role` 严格使用 `trigger` 或 `view`）。
- 事件建模遵循标准 Event Modeling 范式写入 `.flow/model.json`：按时间顺序拆分垂直切片，每个切片通过 `screenIds` 绑定所属屏幕；命令产出领域事件，事件投影为视图，自动化由视图驱动并派发下游命令，底层事件按 `aggregate` 归入独立事件流。
- 存在方案权衡或待拍板歧义时，在 `.flow/model.json` 的 `hotspots` 中挂接热点卡片并关联目标节点，让人类直接在画布批注决策。
- 视觉规范写入 `.flow/tokens.json`，领域术语写入 `.flow/glossary.json`，保持界面文案与事件模型术语一致。
