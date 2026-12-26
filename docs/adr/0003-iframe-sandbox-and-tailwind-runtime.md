# iframe 沙盒隔离与默认 Tailwind CSS 运行时

Status: accepted

每个原型屏幕运行在独立的 `<iframe srcDoc sandbox="allow-scripts">` 容器内，在 `<head>` 优先注入桥接脚本、`--fl-*` 语义令牌以及通过 CDN 加载的 Tailwind CSS v4 运行时与 `@theme` 映射，并在拼装前剥离误写的文档外壳。该隔离保证原型样式与脚本严格局限在视口边界内，同时让 AI 直接使用标准 Tailwind 原子类快速编写响应式原型。

## 备选方案

- **宿主 DOM 直接渲染或 Shadow DOM**：无法隔离 `position: fixed`、视口媒体查询与原型脚本对宿主状态的干扰。
- **随包内嵌离线样式引擎**：显著放大 CLI 包体积并增加同步维护负担。

## 影响

- 宿主监听 `postMessage` 时校验 `event.source` 与对应 `iframe.contentWindow` 一致，防止跨帧消息串扰。
- 页面模式（`layout: "page"`）通过 iframe 内 `ResizeObserver` 上报内容高度实现长页面完整展示。
