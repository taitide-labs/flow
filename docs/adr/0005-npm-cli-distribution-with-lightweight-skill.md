# NPM 独立 CLI 分发与轻量 Skill 解耦

Status: accepted

Flow 以公开 NPM 包 `@taitide/flow` 分发，包内包含预编译静态画布模板 `dist/template.html`、兼容 Node.js 与 Bun 的零依赖 CLI 入口 `dist-cli/flow.js` 以及轻量 Agent Skill；Skill 仅承载协作流程、数据契约与 CLI 调用说明。业务项目通过 `bunx @taitide/flow` 或 `npx @taitide/flow` 即可使用，并通过 `flow skill install` 一键安装 Skill。

## 备选方案

- **将前端源码与构建脚本直接放入 Skill 目录**：依赖管理与版本升级困难，无法以标准开发者工具形态独立分发。

## 影响

- 发版流程通过 Release PR 自动执行校验、打包、Sigstore Provenance 签名与 npm Trusted Publishing 发布。
