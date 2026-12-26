---
name: flow
description: 使用 Flow 视觉化画布对齐产品需求、响应式页面原型与 Event Modeling；当需要向人类展示界面布局、交互流程、领域事件模型或根据人类批注迭代需求方案时必须使用；若是纯后端重构或无须人机界面决策的任务则无需使用。
---

Flow 通过项目根目录下的 `.flow/` 纯文本目录承载产品设计资产，配合 `@taitide/flow` CLI 提供的本地画布完成人机评审闭环。AI 编写与维护 `.flow/` 下的设计文件并校验通过，人类在浏览器画布中切换视口体验原型、查看事件流推演并留下精准批注。

## 命令入口

优先使用已安装的 `flow` 命令；若当前环境未全局安装，使用 `bunx @taitide/flow`（无 Bun 时回退 `npx @taitide/flow`）。执行 `--help` 查看完整子命令。

## 工作流

- 若当前工作区尚无 `.flow/` 目录，先执行 `flow init --name "<项目名>"` 初始化目录结构。
- 根据人类需求编写或更新 `.flow/` 下的屏幕原型、设计令牌、事件模型与领域词典，保存后执行 `flow validate` 校验全部引用与 DOM 绑定无报错。
- 校验通过后，在后台启动画布服务 `flow dev --no-open`（或按需指定 `--port`），将访问地址告知人类刷新或打开评审。
- 收到人类评审反馈时，读取 `.flow/feedback.md` 或执行 `flow comments --open`，依据每条意见尾部的 `<!-- flow:... -->` 锚点定位目标文件、DOM 元素、事件节点、热点或设计规范。
- 按批注完成修改并再次通过 `flow validate` 后，执行 `flow comment resolve <id> --reply "<变更说明>"` 标记已解决并同步更新 `.flow/feedback.md`。

## 设计文件编写约定

字段结构与示例见 [schema.md](./references/schema.md)。

- 界面原型写在 `.flow/screens/*.html`，仅包含语义 HTML 片段与必要的原型交互脚本，省去完整文档外壳。画布默认注入 Tailwind CSS v4 与基于 `.flow/tokens.json` 映射的主题令牌类（如 `bg-bg`、`bg-surface`、`border-border`、`text-ink`、`text-muted`、`bg-accent`）及 `.fl-btn`、`.fl-badge`、`.fl-card`、`.fl-input` 原语。
- 结合本次需求所涉及的平台在 `.flow/project.json` 中为每个屏幕选择 `platform`（`web`、`mobile`、`desktop`）、`layout`（固定视口 `app` 或自适应长页 `page`）及所需 `viewports`（`phone`、`tablet`、`laptop`、`wide`）。响应式 Web 或跨端同构页面维护单个 HTML 并用 Tailwind 响应式前缀适配声明的视口；原生移动端与桌面端或后台差异较大时拆分为独立屏幕，只声明该屏幕真实需要的视口。
- 在可触发动作的元素上标注 `data-flow-id` 与 `data-flow-command="<commandId>"`，在展示投影数据的区域标注 `data-flow-id` 与 `data-flow-view="<readModelId>"`，并在 `.flow/model.json` 对应节点的 `domBindings` 中成对登记。
- 事件建模遵循标准 Event Modeling 范式写入 `.flow/model.json`：按时间顺序拆分垂直切片，命令产出领域事件，事件投影为视图；自动化由视图驱动并派发下游命令，底层领域事件通过 `aggregate` 归入独立事件流。
- 存在方案权衡或待拍板歧义时，在 `.flow/model.json` 的 `hotspots` 中挂接热点卡片并关联目标节点，让人类直接在画布批注决策。
- 视觉规范写入 `.flow/tokens.json`，领域术语写入 `.flow/glossary.json`，保持界面文案与事件模型术语一致。
