# Three.js 学习与演示工具 - 需求拆解文档

## 产品概述

- **产品类型**: 交互式教程/学习工具
- **场景类型**: <scene_type>prototype-app</scene_type>
- **目标用户**: 希望从零学习 Three.js 的前端开发者、图形学入门者
- **核心价值**: 从底层原理（WebGL/渲染管线）逐步递进，每个知识点配合可交互的 3D 演示和可编辑代码，让学习者边看边改边理解
- **界面语言**: 中文
- **主题偏好**: 深色（代码编辑器 + 3D 画布天然适合深色主题）
- **导航模式**: 路径导航
- **导航布局**: Sidebar（左侧章节目录）

---

## 页面结构总览

| 页面名称 | 文件名 | 路由 | 页面类型 | 入口来源 |
|---------|-------|------|---------|---------|
| 课程学习页 | `LessonPage.tsx` | `/lesson/:chapterId/:sectionId` | 一级 | 侧边栏导航 |
| 首页/概览 | `HomePage.tsx` | `/` | 一级 | 导航 |

> **说明**：核心学习体验集中在 `LessonPage.tsx` 单页内完成（左侧目录 + 主内容区 = 讲解 + 演示 + 代码），符合"围绕同一份数据/同一任务流合并"的收敛原则。首页作为课程概览和入口。

---

## 页面布局建议

### LessonPage（核心学习页）

- **布局模式**: **三栏主从布局** —— 左栏（章节导航）+ 中栏（讲解文本）+ 右栏（3D 演示 + 代码编辑器）
- **视觉重心**: 右栏（3D 演示画布）—— 学习者的核心动作是"看讲解 → 看 3D 效果 → 改代码 → 看效果变化"，演示区是视觉焦点
- **结果承载区**:
  - 3D 演示画布（右栏上方）：实时渲染当前章节对应的 Three.js 场景，支持鼠标旋转/缩放
  - 代码编辑器（右栏下方）：展示当前演示对应的 Three.js 代码，可编辑、可运行
  - 初始态：加载第一章第一节的默认 demo 场景（一个旋转的立方体 + 基础光照）

### HomePage（首页）

- **布局模式**: 单栏卡片网格布局
- **视觉重心**: 课程路径总览（学习进度 + 章节卡片）
- **结果承载区**: 学习进度条 + 章节卡片列表；初始态展示完整课程大纲

---

## 导航配置

- **导航布局**: Sidebar（左侧固定，课程目录树）
- **导航项**（仅一级页面）:

| 导航文字 | 路由 | 图标 |
|---------|------|------|
| 课程首页 | `/` | Home |
| 第一章：WebGL 基础 | `/lesson/ch01/sec01` | BookOpen |
| 第二章：Three.js 核心概念 | `/lesson/ch02/sec01` | Box |
| 第三章：光照与材质 | `/lesson/ch03/sec01` | Sun |
| 第四章：几何体与模型 | `/lesson/ch04/sec01` | Shapes |
| 第五章：动画与交互 | `/lesson/ch05/sec01` | Play |
| 第六章：实战项目 | `/lesson/ch06/sec01` | Rocket |

> **说明**：侧边栏每一章可展开显示子章节（sec01、sec02...），点击切换当前学习内容，不跳离页面，通过路由参数切换内容。

---

## 数据来源声明

| 数据/操作 | 来源类型 | 实现要求 | mock 兜底 |
|---|---|---|---|
| 课程章节与讲解内容 | demo-mock | `src/data/curriculum.ts` 中定义完整的章节结构、讲解文本、对应代码示例 | ✅ 本身就是 mock，内置 6 章 ~20 节完整教程内容 |
| 3D 场景渲染代码 | demo-mock | 每节配套一份可运行的 Three.js 代码字符串，存入 curriculum 数据 | ✅ 每节都有完整可运行的示例代码 |
| 代码编辑运行结果 | 前端实时执行 | 使用 `new Function()` 或 eval-in-iframe 安全沙箱执行用户修改后的代码，重新初始化 Three.js 场景 | 代码执行出错时在画布下方显示错误信息（红色提示条） |
| 学习进度 | local-persist | localStorage key=`__app_threelearn_progress`，保存已完成章节 | 无（首次访问为空进度） |
| 代码收藏/笔记 | local-persist | localStorage key=`__app_threelearn_notes`，按章节保存用户修改后的代码 | 无 |

---

## 功能列表

### 页面: HomePage（课程首页）

- **页面目标**: 让学习者了解课程结构、查看学习进度、快速进入学习
- **功能点**:
  - **课程概览展示**: 展示课程简介、学习路径图、预计学时、难度等级
  - **学习进度追踪**: 进度条展示已完成章节数/总章节数，各章节卡片标注完成状态
  - **快速进入学习**: 点击"继续学习"按钮跳转到上次学习的章节，或点击任意章节卡片直接进入

### 页面: LessonPage（课程学习页）

- **页面目标**: 边学边练，通过"讲解 + 演示 + 改代码"的三位一体方式掌握 Three.js
- **功能点**:
  - **章节内容讲解**（中栏）: 以 Markdown 排版展示当前章节的原理讲解，从 WebGL 渲染管线底层讲起，逐步过渡到 Three.js 封装；支持代码片段高亮、公式/示意图
  - **3D 实时演示**（右栏上方）: 基于 three.js + @react-three/fiber 渲染当前章节对应的 3D 场景，支持 OrbitControls 鼠标交互（旋转、缩放、平移）；场景会随着代码改动实时更新
  - **可编辑代码编辑器**（右栏下方）: 使用 CodeMirror/Monaco 展示当前演示对应的 Three.js 源码，用户可修改代码并点击"运行"按钮实时更新 3D 场景；支持重置为示例代码
  - **章节导航切换**（左栏）: 树形目录展示所有章节，高亮当前位置；支持展开/收起章节，点击切换；上下节快捷按钮
  - **代码执行安全沙箱**: 用户代码在隔离的 iframe 或受控作用域中执行，避免污染主页面；错误捕获并友好展示（错误信息 + 行号）
  - **学习进度标记**: 阅读完一节后可点击"标记为已完成"，进度存入 localStorage，下次打开自动恢复

---

## 数据共享配置

| 存储键名 | 数据说明 | 使用页面 |
|---------|---------|---------|
| `__global_threelearn_currentSection` | 当前学习的章节 ID，类型 `string` | 课程学习页、首页（继续学习跳转用） |
| `__global_threelearn_curriculum` | 完整课程大纲数据，类型 `IChapter[]` | 课程学习页、首页 |

```ts
interface IChapter {
  id: string;
  title: string;
  description: string;
  sections: ISection[];
}

interface ISection {
  id: string;
  title: string;
  chapterId: string;
  content: string;          // Markdown 讲解内容
  demoCode: string;         // 初始示例代码 (Three.js)
  initialCamera?: {         // 初始相机位置
    position: [number, number, number];
    target: [number, number, number];
  };
  difficulty: 1 | 2 | 3;    // 难度等级
  estimatedMinutes: number;
}

interface IProgress {
  completedSections: string[];
  lastSectionId: string;
  lastVisitTime: number;
}
```

---

## 技术选型

- **渲染层**: `three.js` + `@react-three/fiber` + `@react-three/drei`
- **理由**: 学习工具需要在 React 组件体系内灵活控制 3D 场景，R3F 能以声明式方式管理 Three.js 生命周期，便于章节切换时的场景重建与代码示例对应
- **代码编辑器**: `@uiw/react-codemirror` 或 `@monaco-editor/react`（轻量优先选 CodeMirror）
- **新增依赖**: `three@latest`, `@react-three/fiber@latest`, `@react-three/drei@latest`, `@uiw/react-codemirror`
- **样式**: Tailwind CSS + shadcn/ui 组件库

---

## 课程内容规划（底层讲解路径）

> 以下为建议的章节结构，体现"从底层到上层"的递进思路，供 curriculum 数据填充参考

| 章 | 主题 | 核心知识点 | 从底层讲解的切入点 |
|---|------|-----------|-----------------|
| 第1章 | WebGL 基础 | 渲染管线、顶点着色器、片元着色器、缓冲区 | 原生 WebGL 代码画一个三角形，理解 GPU 渲染的本质 |
| 第2章 | Three.js 核心 | Scene、Camera、Renderer 三大件 | 对比原生 WebGL，看 Three.js 封装了什么、为什么这样设计 |
| 第3章 | 光照与材质 | 各种 Light、Material 类型 | 从 Phong 光照模型原理讲起，理解材质参数如何影响片元颜色 |
| 第4章 | 几何体与模型 | 内置几何体、BufferGeometry、模型加载 | 从顶点数据结构讲起，理解几何体本质是顶点缓冲区 |
| 第5章 | 动画与交互 | requestAnimationFrame、射线拾取、控制器 | 从矩阵变换原理讲动画，从射线检测原理讲交互拾取 |
| 第6章 | 实战项目 | 综合案例（如 3D 产品展示、粒子效果） | 整合所有知识点，从零搭建一个完整场景 |

-------

<scene_type>prototype-app</scene_type>

# UI 设计指南

## 1. 设计推导依据

- **参考意图**: Free Direction —— 无参考材料，从"Three.js 底层学习与演示工具"的内容语义自主建立视觉系统
- **核心情绪 / 应用类型**: 面向开发者的交互式学习工具，强调"从底层理解 3D 渲染原理"，需要精密感、可探索感与代码可信度
- **独特记忆点**: 左侧代码/原理讲解 + 右侧实时 WebGL 画布的"双栏对照学习"，主色采用 Three.js 经典橙，并以线框网格底纹呼应 3D 空间坐标系

## 2. Art Direction

- **方向名**: Developer Lab 开发者实验室
- **Design Style**: Terminal Minimal Dark + Swiss Grid —— 深色底降低画布视觉干扰，精密网格承载知识结构，代码与渲染结果并排对照
- **DNA 参数**: 圆角 subtle（`rounded-md`）/ 阴影 none（纯边界分隔）/ 间距 compact（`gap-3` / `p-4`）/ 字体方向：等宽代码 + 几何无衬线标题 / 装饰手法：细网格线、坐标轴线、极细边框
- **应用类型**: Tool —— 双栏工作区布局，左侧学习内容 + 右侧实时演示画布

## 3. Color System

**色彩关系**: 深空灰背景 + Three.js 橙主色 + 青蓝辅助高亮 + 等宽代码语法色，整体低饱和、高对比、聚焦画布
**配色设计理由**: 深色底让 WebGL 渲染画面成为视觉焦点；橙色承担 CTA 与当前章节锚点，青蓝用于代码高亮与交互反馈；中性灰阶支撑多层级信息结构
**主色推导**: 以 Three.js 官方文档的橙色调为锚点（hsl 24°），降低饱和度适配长时间学习场景，避免刺眼；accent 选用偏冷青蓝与橙色形成冷暖对比，用于代码关键字与 hover 态
**使用比例**: 70% 深空中性 / 22% 辅助灰阶与代码色 / 8% 橙色主色；主色只用于章节激活、主按钮、关键标记，不泛滥到边框与 icon

| 角色 | CSS 变量 | Tailwind Class | HSL 值 | 设计说明 |
|---|---|---|---|---|
| bg | `--background` | `bg-background` | hsl(220 13% 8%) | 深空灰页面背景，降低眼部疲劳 |
| card | `--card` | `bg-card` | hsl(220 11% 12%) | 代码面板、讲解卡片、侧边栏 |
| text | `--foreground` | `text-foreground` | hsl(210 15% 92%) | 标题与正文，高对比可读 |
| textMuted | `--muted-foreground` | `text-muted-foreground` | hsl(215 10% 55%) | 注释、行号、辅助说明 |
| primary | `--primary` | `bg-primary` / `text-primary` | hsl(24 90% 55%) | Three.js 橙，主交互与当前章节 |
| primaryForeground | `--primary-foreground` | `text-primary-foreground` | hsl(24 30% 8%) | 主色上的深色文字 |
| accent | `--accent` | `bg-accent` | hsl(200 40% 18%) | 冷青灰底，hover/选中/代码背景 |
| accentForeground | `--accent-foreground` | `text-accent-foreground` | hsl(200 70% 75%) | 青蓝高亮文字，代码关键字 |
| border | `--border` | `border-border` | hsl(215 10% 20%) | 极细边界，分隔面板与画布 |

**语义色提示**: 成功 hsl(142 50% 45%) / 警告 hsl(38 85% 55%) / 错误 hsl(0 70% 58%)；三态均提供 bg/border/text，饱和度与 primary 对齐（±10%），保持整体色温克制，避免状态色盖过画布

## 4. 字体与节奏

- **font-display**: Space Grotesk —— 几何感强、字腔开阔，适合技术标题与章节序号，传达精密与现代感
- **font-body**: IBM Plex Mono —— 等宽字体统一承载代码、讲解正文与 UI 文案，强化开发者工具的终端质感
- **字号**: H1 text-4xl；H2 text-2xl；H3 text-lg；body text-sm ~ text-base；代码 text-sm（行高 1.6）
- **圆角**: 小（`rounded-md`）—— 工具属性优先，保留轻微圆角避免生硬，不抢画布焦点

## 5. 全局布局契约

- **Reference Layout Use**: 按需求结构推导
- **Page / Section Order**: 首页（章节目录）→ 章节学习页（双栏：左讲解/代码，右 3D 画布）→ 底部进度与章节切换
- **Standard Content Zone**: Tool `max-w-none`（全屏工作区）— 学习工具需充分利用屏幕宽度，左右分栏各占约 50%
- **Shell / Frame Alignment**: 顶部导航栏全宽，内容区与导航同宽对齐，左右分栏独立滚动
- **Padding & Rhythm**: `px-4 md:px-6 py-4 md:py-6`，面板内边距 `p-4`，代码块内边距 `p-3`
- **Full-bleed Zones**: 3D 画布区域全高铺满右侧面板，无内边距，渲染区域贴边显示
- **Local Narrowing**: 讲解正文段落最大行宽 `max-w-prose`，避免过长行影响阅读
- **Overflow Strategy**: 代码块 `overflow-x-auto`，侧边章节目录 `overflow-y-auto`，画布区域固定尺寸不滚动
- **Flexibility Boundary**: 移动端自动切换为上下布局（上画布下讲解），允许调整 padding 与字号；不允许改变主色、圆角语言与分栏逻辑

## 6. 视觉与动效

- **装饰**: 细线网格 / 坐标轴刻度 / 代码语法高亮
- **阴影/边界**: 无阴影，全靠 1px border 分隔面板；画布可带 1px 内发光描边
- **动效**: 克制 —— hover 态使用背景色微变与左侧边框提示；章节切换有轻微淡入；3D 画布本身的交互动效由 three.js 控制，UI 层不叠加多余动画

## 7. 组件原则

- 左侧目录：当前章节用 primary 色左侧条 + 文字高亮，hover 用 accent 底
- 代码块：深色卡底 + 语法高亮 + 行号 + "运行/重置"按钮悬浮于右上角
- 画布控制器：slider / toggle / 按钮组排列在画布底部或右侧，紧凑排列，label 用等小字
- 提示/笔记卡片：带边框的 card，icon 在前，文字用 muted 色，不打断阅读流
- 所有交互元素必须有 `:focus-visible` 轮廓（2px primary 色 outline）

## 8. Image Direction

- **Image Role**: 无强制图片需求，视觉记忆点来自 3D 实时渲染画布本身、代码语法高亮和线框网格装饰
- **Image Art Direction**: 若需章节封面/头图，采用"线框 3D 几何体 + 深色底 + 橙色边缘光"的极简渲染风格，构图居中，留足文字空间
- **Image Prompt Keywords**: wireframe 3D geometry, dark navy background, orange rim light, minimal technical rendering, orthographic view, grid floor, subtle depth of field, clean edges
- **Image Avoidance**: 避免炫彩粒子、赛博霓虹过载、卡通低多边形、通用科技感蓝紫渐变背景、人物剪影

## 9. Anti-patterns

- **Split personality**: 有的页面深色有的页面浅色；全站统一深空灰底色系统
- **Canvas starvation**: UI 元素挤占 3D 画布空间；画布始终是右侧主角，UI 控件贴边紧凑排列
- **Default SaaS drift**: 回到蓝紫渐变 + 白卡风格；用 Three.js 橙 + 深空灰 + 等宽字体锚定开发者工具气质
- **Invisible interaction**: 只做 hover 不做 focus-visible；所有按钮、slider、代码运行按钮都要有键盘可访问状态
- **Mono-hue tyranny**: 橙色铺满按钮、icon、边框、链接、高亮；primary 只用于当前章节与主行动，代码高亮交给 accent 青蓝与语义色
- **Code block neglect**: 代码块回退到默认 shadcn 样式；代码块必须有行号、语法高亮、复制/运行按钮，是核心学习载体