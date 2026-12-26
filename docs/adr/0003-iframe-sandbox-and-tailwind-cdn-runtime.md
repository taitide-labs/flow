# iframe 沙盒隔离与默认 Tailwind CDN 运行时

Status: accepted

每个原型屏幕渲染在独立的 `<iframe srcDoc sandbox="allow-scripts">` 容器内，在 `<head>` 优先注入桥接脚本、语义设计令牌与 Tailwind CSS v4 CDN 运行时，并在拼接前剥离 AI 误写的完整 HTML 文档外壳。此方案从物理层面阻断原型 CSS 与脚本污染宿主画布或越界，同时让外部 AI 无需手写冗长样式表即可快速构建响应式界面。

## 备选方案

- **在宿主 DOM 内直接渲染或使用 Shadow DOM**：无法阻止原型脚本干扰宿主全局状态，且 `position: fixed` 与媒体查询难以按独立视口尺寸隔离。
- **内置离线打包版 Tailwind 引擎**：显著增大 CLI 分发包体积与维护成本，而目标使用场景具备正常网络条件，直接加载 CDN 更轻量。

## 影响

- 宿主监听 `postMessage` 时强制校验 `event.source` 与对应 `iframe.contentWindow` 一致，防止跨帧消息串扰。
- 原型在无网络环境下会退化为基础 `--fl-*` 语义令牌与 `.fl-*` 原语样式，仍保持基本可读。
