# Flow `.flow/` 文件结构参考

## 目录布局

```text
.flow/
├── project.json          # 项目信息与屏幕注册表
├── tokens.json           # 设计系统语义令牌
├── model.json            # Event Modeling 切片、节点、连线与热点
├── glossary.json         # 统一语言词典
├── comments.json         # 批注数据
├── feedback.md           # 自动生成的待处理反馈列表（只读消费）
└── screens/*.html        # 语义 HTML 片段
```

## `.flow/screens/*.html`

仅编写片段，省略 `<!DOCTYPE>`、全局样式重置与字体声明。可用共享令牌与原语类：

- 颜色变量：`--fl-bg`、`--fl-surface`、`--fl-surface-subtle`、`--fl-border`、`--fl-text`、`--fl-muted`、`--fl-accent`、`--fl-accent-soft`、`--fl-accent-fg`、`--fl-success`、`--fl-warning`、`--fl-danger`。
- 圆角与字体：`--fl-radius-sm`、`--fl-radius-md`、`--fl-radius-lg`、`--fl-font-sans`、`--fl-font-mono`。
- 基础原语：`.fl-btn`、`.fl-btn-primary`、`.fl-btn-success`、`.fl-btn-danger-ghost`、`.fl-badge`、`.fl-badge-accent`、`.fl-badge-success`、`.fl-badge-warn`、`.fl-card`、`.fl-input`、`.fl-mono`、`.fl-num`。

DOM 绑定属性写法：

```html
<button class="fl-btn fl-btn-primary" data-flow-id="composer.send" data-flow-command="cmd-send-message">发送</button>
<section data-flow-id="chat.stream" data-flow-view="rm-message-feed">...</section>
```

## `.flow/project.json`

```json
{
  "id": "<project-id>",
  "name": "<项目名称>",
  "summary": "<一句话定位>",
  "updatedAt": "<ISO-8601>",
  "designSystemPosition": { "x": 1440, "y": 80 },
  "screens": [
    {
      "id": "workspace-main",
      "title": "<页面标题>",
      "route": "/path",
      "file": "screens/workspace-main.html",
      "breakpoint": "desktop",
      "deviceChrome": "desktop",
      "shell": "shared",
      "x": 80,
      "y": 80
    }
  ]
}
```

`breakpoint` 可选 `mobile`、`tablet`、`desktop`、`wide`；`deviceChrome` 可选 `mobile`、`desktop`、`browser`、`none`。

## `.flow/model.json`

```json
{
  "x": 80,
  "y": 980,
  "slices": [
    { "id": "slice-1", "order": 1, "title": "<切片名称>", "pattern": "state_change", "screenIds": ["workspace-main"] }
  ],
  "nodes": [
    {
      "id": "cmd-send-message",
      "sliceId": "slice-1",
      "kind": "command",
      "title": "<节点标题>",
      "summary": "<职责简述>",
      "aggregate": "<领域事件流名称>",
      "fields": [{ "name": "text", "type": "string", "required": true }],
      "gwt": [{ "id": "gwt-1", "title": "<场景>", "given": ["<前置>"], "when": "<动作>", "then": ["<结果>"] }],
      "domBindings": [{ "screenId": "workspace-main", "flowId": "composer.send", "role": "trigger", "label": "<元素名>" }],
      "terms": ["<领域术语>"]
    }
  ],
  "edges": [
    { "id": "e1", "from": "cmd-send-message", "to": "evt-message-submitted", "kind": "emits", "label": "<可选标签>" }
  ],
  "hotspots": [
    {
      "id": "hs-1",
      "sliceId": "slice-1",
      "targetNodeId": "cmd-send-message",
      "title": "<热点标题>",
      "question": "<待人类拍板的具体问题>",
      "severity": "decision"
    }
  ]
}
```

- `nodes[].kind` 可选 `command`、`event`、`read_model`、`automation`。
- `edges[].kind` 可选 `triggers`、`emits`、`projects`、`automates`。
- `hotspots[].severity` 可选 `decision`、`risk`、`question`。

## `.flow/feedback.md` 锚点格式

每行一条待处理批注，尾部隐藏注释携带定位元数据：

```markdown
- <人类评审意见> <!-- flow:id=<commentId> kind=<decision|change|question> target=<dom|event_node|hotspot|design_system> file=<相对路径> flow_id=<可选> selector=<可选> node=<可选> hotspot=<可选> -->
```
