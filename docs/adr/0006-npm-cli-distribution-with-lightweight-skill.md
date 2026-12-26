# NPM 独立 CLI 分发与轻量 Skill 解耦

Status: accepted

将 Flow 打包为公开 NPM 包 `@taitide/flow`，随包分发预构建前端产物 `dist/`、兼容 Node.js 与 Bun 的 CLI 入口 `dist-cli/flow.js` 以及轻量 Agent Skill；Skill 仅承载协作流程、数据契约与 CLI 调用入口，不内嵌前端源码或重依赖。外部项目通过 `npx @taitide/flow` 或 `bunx @taitide/flow` 即可零污染运行，并支持 `flow skill install` 一键安装 Skill。

## 备选方案

- **在 Skill 目录内直接放置运行脚本与前端代码**：无法干净管理 React/Vite 构建产物与跨运行时依赖，版本难以统一升级，也不具备独立开发者工具的分发形态。

## 影响

- 每次发布前通过 `prepack` 自动构建 `dist/` 与 `dist-cli/`，并由 Release PR 工作流配合 npm Trusted Publishing 自动发版。
- 服务端通过包安装路径定位静态前端资源，彻底与目标项目的 `process.cwd()` 解耦。
