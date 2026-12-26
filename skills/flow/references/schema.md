# Flow `.flow/` 文件结构参考

## 目录布局

```text
.flow/
├── project.json          # 项目信息与屏幕注册表
├── tokens.json           # 设计系统语义令牌
├── model.json            # Event Modeling 切片、节点、连线与热点
├── glossary.json         # 统一语言词典
├── screens/*.html        # 语义 HTML 片段
└── index.html            # `flow build` 编译生成的单文件静态画布
```

## `.flow/screens/*.html`

仅编写 HTML 片段。画布默认加载 Tailwind CSS v4 并注入主题令牌与基础原语：

- Tailwind 语义色类：`bg-bg`、`bg-surface`、`bg-surface-subtle`、`border-border`、`text-ink`、`text-muted`、`bg-accent`、`text-accent`、`bg-accent-soft`、`text-accent-fg`、`text-success`、`text-warning`、`text-danger`。
- CSS 变量：`--fl-bg`、`--fl-surface`、`--fl-surface-subtle`、`--fl-border`、`--fl-text`、`--fl-muted`、`--fl-accent`、`--fl-accent-soft`、`--fl-accent-fg`、`--fl-success`、`--fl-warning`、`--fl-danger`、`--fl-radius-sm`、`--fl-radius-md`、`--fl-radius-lg`、`--fl-font-sans`、`--fl-font-mono`。
- 基础原语：`.fl-btn`、`.fl-btn-primary`、`.fl-btn-success`、`.fl-btn-danger-ghost`、`.fl-badge`、`.fl-badge-accent`、`.fl-badge-success`、`.fl-badge-warn`、`.fl-card`、`.fl-input`、`.fl-mono`、`.fl-num`。

DOM 绑定属性写法：

```html
<button class="fl-btn fl-btn-primary" data-flow-id="login.submit" data-flow-command="cmd-login">登录</button>
<section data-flow-id="home.feed" data-flow-view="rm-product-feed">...</section>
```

## `.flow/project.json`

```json
{
  "id": "<project-id>",
  "name": "<项目名称>",
  "summary": "<一句话定位>",
  "updatedAt": "<ISO-8601>",
  "screens": [
    {
      "id": "store-home",
      "title": "<页面标题>",
      "route": "/",
      "file": "screens/store-home.html",
      "platform": "web",
      "layout": "page",
      "viewports": ["phone", "tablet", "laptop", "wide"],
      "defaultViewport": "laptop",
      "shell": "shared",
      "x": 80,
      "y": 0
    }
  ]
}
```

- `platform` 可选 `web`、`mobile`、`desktop`。
- `layout` 可选 `app`（固定视口内部滚动）或 `page`（长页面自适应高度）。
- `viewports` 为该屏幕需要展示的视口子集，可选 `phone`（390×844）、`tablet`（768×1024）、`laptop`（1280×800）、`wide`（1440×900）。
- `shell` 可选 `shared`（默认注入 Tailwind 与设计令牌）或 `raw`。

## `.flow/model.json`

```json
{
  "x": 80,
  "y": 980,
  "slices": [
    { "id": "slice-1", "order": 1, "title": "<切片名称>", "pattern": "state_change", "screenIds": ["store-home"] }
  ],
  "nodes": [
    {
      "id": "cmd-login",
      "sliceId": "slice-1",
      "kind": "command",
      "title": "<节点标题>",
      "summary": "<职责简述>",
      "aggregate": "<领域事件流名称>",
      "fields": [{ "name": "email", "type": "string", "required": true }],
      "gwt": [{ "id": "gwt-1", "title": "<场景>", "given": ["<前置>"], "when": "<动作>", "then": ["<结果>"] }],
      "domBindings": [{ "screenId": "store-home", "flowId": "login.submit", "role": "trigger", "label": "<元素名>" }],
      "terms": ["<领域术语>"]
    }
  ],
  "edges": [
    { "id": "e1", "from": "cmd-login", "to": "evt-user-logged-in", "kind": "emits", "label": "<可选标签>" }
  ],
  "hotspots": [
    {
      "id": "hs-1",
      "sliceId": "slice-1",
      "targetNodeId": "cmd-login",
      "title": "<热点标题>",
      "question": "<待人类拍板的具体问题>",
      "severity": "decision"
    }
  ]
}
```

- `slices[].pattern` 可选 `state_change`、`state_view`、`automation`、`translation`。
- `nodes[].kind` 可选 `command`、`event`、`read_model`、`automation`。
- `nodes[].domBindings[].role` 可选 `trigger`、`view`。
- `edges[].kind` 可选 `triggers`、`emits`、`projects`、`automates`。
- `hotspots[].severity` 可选 `decision`、`risk`、`question`。

## `.flow/tokens.json`

```json
{
  "name": "<主题名称>",
  "mode": "light",
  "accent": "#2563EB",
  "accentName": "钴蓝",
  "neutralTint": "zinc",
  "radius": "balanced",
  "density": "comfortable",
  "fontSans": "Inter",
  "fontMono": "JetBrains Mono",
  "palette": {
    "bg": "#FFFFFF",
    "surface": "#FAFAFB",
    "surfaceSubtle": "#F3F4F6",
    "border": "#E5E7EB",
    "text": "#111318",
    "textMuted": "#6B7280",
    "accent": "#2563EB",
    "accentSoft": "#EFF6FF",
    "accentFg": "#FFFFFF",
    "success": "#059669",
    "warning": "#D97706",
    "danger": "#DC2626"
  }
}
```

## `.flow/glossary.json`

```json
[
  {
    "id": "term-1",
    "term": "<术语名称>",
    "aliases": ["<别名>"],
    "context": "<限界上下文>",
    "definition": "<精准定义>",
    "linkedNodeIds": ["cmd-login"]
  }
]
```

## 导出反馈 Markdown 锚点格式

```markdown
- <人类评审意见> <!-- flow:kind=<decision|change|question> target=<dom|event_node|hotspot|design_system> file=<相对路径> flow_id=<可选> selector=<可选> node=<可选> hotspot=<可选> -->
```
