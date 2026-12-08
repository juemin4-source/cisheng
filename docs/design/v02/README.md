# 此生 · 通用设计 Token v0.2

候选基线，等待视觉验收。80% 是设计目标，并非已测量的页面覆盖率。

- `index.html`：离线交互式设计验收页，内嵌本版本的 CSS 和 JSON 快照。
- `life-tokens.json`：原始值、语义角色与组件映射。`{group.name}` 为本包自定义引用记法（非完整 DTCG 规范）。
- `life-tokens.css`：CSS 自定义属性，供 Web 原型接入。

## 使用

```html
<link rel="stylesheet" href="life-tokens.css">
<html data-life-ambient="citrus" data-life-motion="quiet">
```

例如按钮使用 `var(--life-semantic-primary)` 而非直接写十六进制值；面板使用 `var(--life-component-panel-radius)`。环境光强度通过 `--life-ambient-strength` 调节，由组件应用于背景光层，不能作用于文字。页面状态变化不应依赖颜色单独表达。系统减少动态偏好优先。

## 边界

沿用 Study 02–05 的色彩和形态方向，规范化间距、状态、可访问性、组件映射。默认青柚系统色、按模块分配环境光、85% 强度、呼吸模式是本轮建议值。没有改动完整版。信纸主题、Logo 资产、沙漏形体、人生方格、相聚图景、专属业务构图不属于全局 token；可引用本规范。暂未完成 HarmonyOS/Windows 原生映射、暗色模式和实际产品的逐页可访问性验收。

## v0.2 · 布局与内缩

- `layout.page-inset` 20px，实际视口 ≤360px 时 `layout.page-inset-current` 回退 16px。390px 基准为 4 栏 / 12px gutter。
- Hero 24px；普通面板 20px；列表组水平内缩 16px，行只负责垂直内缩；控件 12px。外边线统一，内部按角色对齐，不要求不同容器的文字共线。
- 导航图标 24px（SVG），普通 20px，辅助 16px；图文间距 12px。
- 验收页提供实时栅格覆盖层。预览与 CSS、JSON 同步更新，旧版本保留。
- 仍为 Web 候选规范，不代表原生平台已验证。
