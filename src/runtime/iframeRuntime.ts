import { compileTailwindThemeCss, compileTokensCss } from "@shared/tokens";
import type { DesignTokens, FlowScreen } from "@shared/types";

const TAILWIND_CDN_URL = "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4";

export function sanitizeScreenHtml(raw: string): string {
  let html = raw.trim();
  const hasFullDoc = /<!doctype\s+html/i.test(html) || /<html[\s>]/i.test(html);
  if (!hasFullDoc) return html;

  const headStyles: string[] = [];
  const headMatch = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html);
  if (headMatch) {
    const styleMatches = headMatch[1].match(/<style[\s\S]*?<\/style>/gi) ?? [];
    headStyles.push(...styleMatches);
  }

  const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  if (bodyMatch) {
    html = `${headStyles.join("\n")}\n${bodyMatch[1].trim()}`;
  } else {
    html = html
      .replace(/<!doctype[^>]*>/gi, "")
      .replace(/<\/?html[^>]*>/gi, "")
      .replace(/<\/?head[^>]*>/gi, "")
      .replace(/<\/?body[^>]*>/gi, "")
      .trim();
  }
  return html;
}

function buildBridgeScript(screenId: string): string {
  const safeId = JSON.stringify(screenId);
  return `<script>
(() => {
  const SCREEN_ID = ${safeId};
  let mode = "select";
  let xray = false;
  let trackedSelectors = [];
  let highlightedFlowIds = new Set();
  let lastHeight = 0;

  function cleanSelector(el) {
    if (!el || el.nodeType !== 1) return "";
    const flowId = el.getAttribute("data-flow-id");
    if (flowId) return '[data-flow-id="' + flowId + '"]';
    if (el.id) return "#" + CSS.escape(el.id);
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && parts.length < 4 && cur !== document.body) {
      let part = cur.tagName.toLowerCase();
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
        if (siblings.length > 1) {
          part += ":nth-of-type(" + (siblings.indexOf(cur) + 1) + ")";
        }
      }
      parts.unshift(part);
      cur = parent;
    }
    return parts.join(" > ");
  }

  function findFlowTarget(el) {
    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.hasAttribute("data-flow-id") || cur.hasAttribute("data-flow-command") || cur.hasAttribute("data-flow-view")) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return el;
  }

  function rectPayload(el) {
    const r = el.getBoundingClientRect();
    const visible =
      r.width > 1 &&
      r.height > 1 &&
      r.bottom > 4 &&
      r.top < window.innerHeight - 4 &&
      r.right > 4 &&
      r.left < window.innerWidth - 4;
    return { x: r.left, y: r.top, width: r.width, height: r.height, visible };
  }

  function emitHeight() {
    if (!document.body) return;
    const h = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
    if (h > 0 && Math.abs(h - lastHeight) > 2) {
      lastHeight = h;
      window.parent.postMessage({ type: "flow:contentHeight", screenId: SCREEN_ID, height: h }, "*");
    }
  }

  function emitRects() {
    if (!document.body) return;
    const flowRects = {};
    document.querySelectorAll("[data-flow-id]").forEach((el) => {
      const id = el.getAttribute("data-flow-id");
      if (id) flowRects[id] = rectPayload(el);
    });
    const selectorRects = {};
    trackedSelectors.forEach((sel) => {
      try {
        const el = document.querySelector(sel);
        if (el) selectorRects[sel] = rectPayload(el);
      } catch {}
    });
    window.parent.postMessage({ type: "flow:rects", screenId: SCREEN_ID, flowRects, selectorRects }, "*");
    emitHeight();
  }

  function applyHighlightStyles() {
    if (!document.body) return;
    document.querySelectorAll("[data-flow-id]").forEach((el) => {
      const id = el.getAttribute("data-flow-id");
      const isCmd = el.hasAttribute("data-flow-command");
      const isView = el.hasAttribute("data-flow-view");
      const active = id && highlightedFlowIds.has(id);
      if (active) {
        el.style.outline = isCmd ? "2px solid #2563EB" : isView ? "2px solid #059669" : "2px solid #6D28D9";
        el.style.outlineOffset = "2px";
        el.style.boxShadow = isCmd
          ? "0 0 0 5px rgba(37, 99, 235, 0.16)"
          : isView
            ? "0 0 0 5px rgba(5, 150, 105, 0.16)"
            : "0 0 0 5px rgba(109, 40, 217, 0.16)";
      } else if (xray && (isCmd || isView)) {
        el.style.outline = isCmd ? "1.5px dashed rgba(37, 99, 235, 0.75)" : "1.5px dashed rgba(5, 150, 105, 0.75)";
        el.style.outlineOffset = "1px";
        el.style.boxShadow = "none";
      } else {
        el.style.outline = "";
        el.style.outlineOffset = "";
        el.style.boxShadow = "";
      }
    });
  }

  let hoverRaf = 0;
  document.addEventListener("mousemove", (e) => {
    if (mode !== "comment") return;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      const raw = document.elementFromPoint(e.clientX, e.clientY);
      if (!raw || raw === document.documentElement || raw === document.body) {
        window.parent.postMessage({ type: "flow:hover", screenId: SCREEN_ID, info: null }, "*");
        return;
      }
      const target = raw.closest("[data-flow-id], button, a, input, textarea, article, section, aside, header, .fl-card") || raw;
      const flowHolder = findFlowTarget(target);
      window.parent.postMessage({
        type: "flow:hover",
        screenId: SCREEN_ID,
        info: {
          screenId: SCREEN_ID,
          selector: cleanSelector(target),
          flowId: target.getAttribute("data-flow-id") || flowHolder?.getAttribute("data-flow-id") || undefined,
          commandId: target.getAttribute("data-flow-command") || flowHolder?.getAttribute("data-flow-command") || undefined,
          viewId: target.getAttribute("data-flow-view") || flowHolder?.getAttribute("data-flow-view") || undefined,
          tag: target.tagName.toLowerCase(),
          text: (target.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 64),
          rect: rectPayload(target),
        },
      }, "*");
    });
  }, true);

  document.addEventListener("mouseleave", () => {
    if (mode === "comment") {
      window.parent.postMessage({ type: "flow:hover", screenId: SCREEN_ID, info: null }, "*");
    }
  });

  document.addEventListener("click", (e) => {
    const raw = e.target;
    if (!raw || raw.nodeType !== 1) return;

    if (mode === "comment") {
      e.preventDefault();
      e.stopPropagation();
      const target = raw.closest("[data-flow-id], button, a, input, textarea, article, section, aside, header, .fl-card") || raw;
      const flowHolder = findFlowTarget(target);
      window.parent.postMessage({
        type: "flow:pick",
        screenId: SCREEN_ID,
        info: {
          screenId: SCREEN_ID,
          selector: cleanSelector(target),
          flowId: target.getAttribute("data-flow-id") || flowHolder?.getAttribute("data-flow-id") || undefined,
          commandId: target.getAttribute("data-flow-command") || flowHolder?.getAttribute("data-flow-command") || undefined,
          viewId: target.getAttribute("data-flow-view") || flowHolder?.getAttribute("data-flow-view") || undefined,
          tag: target.tagName.toLowerCase(),
          text: (target.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 64),
          rect: rectPayload(target),
        },
      }, "*");
      return;
    }

    if (mode === "interact") {
      const cmdEl = raw.closest("[data-flow-command]");
      if (cmdEl) {
        window.parent.postMessage({
          type: "flow:trigger",
          screenId: SCREEN_ID,
          flowId: cmdEl.getAttribute("data-flow-id") || undefined,
          commandId: cmdEl.getAttribute("data-flow-command") || undefined,
        }, "*");
      }
      setTimeout(emitRects, 80);
    }
  }, true);

  window.addEventListener("scroll", () => emitRects(), { passive: true });
  window.addEventListener("resize", () => emitRects());

  window.addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      window.parent.postMessage({
        type: "flow:wheelZoom",
        screenId: SCREEN_ID,
        deltaY: e.deltaY,
        clientX: e.clientX,
        clientY: e.clientY,
      }, "*");
    }
  }, { passive: false });

  window.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("gesturechange", (e) => {
    e.preventDefault();
    const delta = (1 - (e.scale || 1)) * 40;
    window.parent.postMessage({
      type: "flow:wheelZoom",
      screenId: SCREEN_ID,
      deltaY: delta,
      clientX: e.clientX || window.innerWidth / 2,
      clientY: e.clientY || window.innerHeight / 2,
    }, "*");
  }, { passive: false });

  window.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "flow:config") {
      if (typeof msg.mode === "string") mode = msg.mode;
      if (typeof msg.xray === "boolean") xray = msg.xray;
      if (Array.isArray(msg.trackedSelectors)) trackedSelectors = msg.trackedSelectors;
      if (Array.isArray(msg.highlightedFlowIds)) {
        highlightedFlowIds = new Set(msg.highlightedFlowIds);
      }
      document.documentElement.style.cursor = mode === "comment" ? "crosshair" : "";
      applyHighlightStyles();
      emitRects();
    } else if (msg.type === "flow:updateTokensCss" && typeof msg.css === "string") {
      let styleEl = document.getElementById("flow-tokens-css");
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "flow-tokens-css";
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = msg.css;
      setTimeout(emitRects, 40);
    } else if (msg.type === "flow:scrollTo" && typeof msg.selector === "string") {
      try {
        const el = document.querySelector(msg.selector);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          setTimeout(emitRects, 260);
        }
      } catch {}
    } else if (msg.type === "flow:measure") {
      emitRects();
    }
  });

  window.addEventListener("DOMContentLoaded", () => {
    applyHighlightStyles();
    emitRects();
    setTimeout(emitRects, 220);
    setTimeout(emitRects, 600);
    if (typeof ResizeObserver !== "undefined" && document.body) {
      const ro = new ResizeObserver(() => emitRects());
      ro.observe(document.body);
    }
  });
})();
</script>`;
}

export function buildScreenSrcDoc(screen: FlowScreen, tokens: DesignTokens): string {
  const isShared = screen.shell === "shared";
  const tokenCss = isShared ? compileTokensCss(tokens) : "";
  const tailwindHead = isShared
    ? `<script src="${TAILWIND_CDN_URL}"></script>\n  <style type="text/tailwindcss" id="flow-tailwind-theme">${compileTailwindThemeCss()}</style>`
    : "";
  const bodyHtml = sanitizeScreenHtml(screen.html);

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style id="flow-tokens-css">${tokenCss}</style>
  ${tailwindHead}
  ${buildBridgeScript(screen.id)}
</head>
<body>
${bodyHtml}
</body>
</html>`;
}
