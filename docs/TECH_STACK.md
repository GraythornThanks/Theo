---
version: "1.0"
project: "Theo"
edition: "Planner × Kitchen Unified Stack"
design_system: "DESIGN.md (Icemint Contour v2.0)"
architecture: "Local-First Optimistic SPA/PWA + Capacitor 7 Android + Self-Hosted FastAPI/SQLModel Monolith"
data_migration_policy: "Clean-slate schema first (SQLModel + Alembic); legacy kitchen.db migration deferred until explicitly requested"
toolchains:
  node: ">=22.0.0"
  pnpm: ">=12.0.0"
  python: ">=3.12"
  uv: ">=0.5.0"
  jdk: "21 (Temurin, for Android APK)"
frontend:
  framework: "React 19.1.x"
  language: "TypeScript 5.8.x (strict)"
  bundler: "Vite 6.3.x (base: \"/\")"
  styling: "Tailwind CSS 4.1.x (@tailwindcss/vite)"
  ui_primitives: "shadcn/ui (Radix UI) + lucide-react 0.511.x"
  router: "react-router-dom 7.6.x (BrowserRouter + React.lazy)"
  state: "zustand 5.0.x"
  storage: "idb-keyval 6.2.x (IndexedDB) + localStorage (sync boot keys)"
  dnd: "@dnd-kit/core 6.3.x + @dnd-kit/sortable 10.0.x + Native Pointer Events"
  pwa: "vite-plugin-pwa 1.0.x (Workbox autoUpdate)"
mobile:
  framework: "Capacitor 7.2.x"
  platform: "Android APK"
  app_id: "com.graythorn.theo"
  app_name: "Theo"
  plugins:
    - "@capacitor/app 7.0.x"
    - "@capacitor/haptics 7.0.x"
    - "@capacitor/local-notifications 7.0.x"
    - "@capacitor-community/keep-awake 7.0.x"
    - "com.graythorn.theo.AppUpdaterPlugin (custom native Java)"
backend:
  framework: "FastAPI >=0.115.0"
  orm: "SQLModel >=0.0.24 (SQLAlchemy 2.0)"
  validation: "Pydantic >=2.10.0 + pydantic-settings >=2.7.0"
  migrations: "Alembic >=1.14.0 (render_as_batch=True)"
  database: "SQLite 3 (WAL mode, sync Session)"
  server: "Uvicorn[standard] >=0.32.0"
  auth_crypto: "stdlib hashlib.scrypt + hmac.compare_digest + SHA-256 token digests"
testing:
  typecheck: "tsc --noEmit"
  frontend_unit: "Vitest 3.1.x"
  backend: "pytest >=8.3.0 + httpx >=0.28.0"
  e2e: "Playwright >=1.65.2"
deployment:
  containers: "Docker Compose (Nginx 1.27-alpine + Python 3.12-slim)"
  ci_mobile: "GitHub Actions (Node 22 + pnpm 12 + Temurin JDK 21)"
---

# Theo 技术选型与全栈架构规范（TECH_STACK.md）

本文档定义 **Theo（个人效率与私厨生活一体化工作台）** 的权威技术选型、版本基准、架构边界与弃用清单，与视觉规范 [DESIGN.md](./DESIGN.md)（Icemint Contour v2.0）及实施路线图 [THEO_PLAN.md](./THEO_PLAN.md) 共同构成工程研发的三大基准文档。

---

## 1. 选型总纲与四大架构原则

1. **全新领域模型优先，不被历史数据绑架开发**：
   - 新开发阶段基于全新 `data/theo.db` 与 **SQLModel + SQLAlchemy 2.0 + Alembic** 规范化关系表推进，启动时自动注入干净的双域开发种子数据（Demo Seed）。
   - 开发和测试使用独立数据库。旧厨房快照可用 `app.import_liwa` 导入新库，详见 [README](../README.md)。
2. **乐观交互与双层离线缓存（Local-First UX）**：
   - 主理人通过会话验证后，支持离线排队的编辑先在 `<1ms` 内更新 Zustand 内存状态与 `IndexedDB`（`idb-keyval`），同步压入效率域 5 秒撤销栈，再经由 `apiRepository` 串行持久化队列异步写云端。
   - 大体积快照与含成品图 DataURL 的菜谱数据全部落 `IndexedDB`，彻底消除 `localStorage` 5MB `QuotaExceededError` 隐患；`localStorage` 仅保留 `<2KB` 首屏同步启动键（主题防闪烁、鉴权凭据元信息、UI 偏好）。
3. **单仓三端同源交付（One Repo, Three Targets）**：
   - 同一套 React 19 + TypeScript 代码库同时构建输出：**桌面/移动 Web PWA**、**Capacitor 7 Android APK（`com.graythorn.theo`）** 与 **微信群免登录点菜公开页（`/invite`，独立路由懒加载极简包）**。
4. **极简自托管运维与长期可维护性**：
   - 服务端保持单机双容器架构（`theo-web` Nginx + `theo-api` FastAPI）与单文件 SQLite WAL 数据库，常驻内存 `<120MB`，零外部中间件（无需 Redis/PostgreSQL/MQ），单文件即可完成整库快照与迁移。

---

## 2. 全栈技术选型全景矩阵（含取舍对比）

| 技术层 | 最终选定方案与版本基准 | 核心职责 | 放弃的备选方案及取舍理由 |
| :--- | :--- | :--- | :--- |
| **前端框架与语言** | **React 19.1 + TypeScript 5.8 (`strict`)** | 双域统一 SPA、严格类型约束 | 放弃 Vue / Svelte：现有 `Theo/src` 与 `liwa-kitchen` 均为 React 19 + TS，零迁移摩擦 |
| **包管理与构建** | **pnpm 12 + Vite 6.3 (`base: "/"`)** | 极速 HMR、ESM 产物与路由拆包 | 放弃 Webpack / Next.js：SSR 会破坏静态 Capacitor APK 离线打包与纯 Nginx 托管 |
| **样式与组件原语** | **Tailwind CSS v4.1 + `shadcn/ui` (Radix UI) + `lucide-react`** | Icemint Contour CSS 变量体系与无障碍交互组件 | 放弃手写 `<dialog>` / Ant Design / MUI：Radix 原语零样式侵入、无障碍完备且包体克制 |
| **前端路由** | **React Router v7 (`react-router-dom ^7.6`, `BrowserRouter`)** | URL 路由、`/invite` 公开页隔离、Android 返回键栈与 `React.lazy` 拆包 | 放弃 TanStack Router：`liwa-kitchen` 11 个页面与路由守卫已基于 React Router v7 验证通过 |
| **状态管理** | **Zustand v5 (`^5.0.5`)** | 6 个高内聚领域 Store，精细订阅零多余重渲染 | 退役单体 React Context (`useAppStore`)；放弃 Redux / TanStack Query（后者与离线串行队列、5 秒同步撤销栈整合过重） |
| **客户端离线持久化** | **`idb-keyval` (`^6.2.1`, IndexedDB) + `localStorage`** | 大容量业务快照/成品图/离线队列落 IndexedDB，首屏主题与 Token 落 localStorage | 放弃纯 `localStorage`（25+ 张压缩菜谱成品图即触发 5MB 配额异常）；放弃 Dexie / RxDB（过度复杂） |
| **跨端拖拽引擎** | **`@dnd-kit/core` + `@dnd-kit/sortable` + 原生 `Pointer Events`** | 离散列表/看板/四象限/菜谱排序用 `@dnd-kit`（桌面+触屏）；时间线甘特图用 `Pointer Events` | 放弃桌面专享 HTML5 Native `draggable`（Android APK 与手机浏览器完全不支持触屏拖拽） |
| **PWA 与离线外壳** | **`vite-plugin-pwa ^1.0` (Workbox `autoUpdate`)** | 静态资源缓存、安装清单与自动更新 | 放弃手写 Service Worker（易出现缓存死锁与 `/api/` 误缓存） |
| **Android 客户端** | **Capacitor 7 (`^7.2`) + `com.graythorn.theo` + `AppUpdaterPlugin`** | 原生常亮、震动、后台准点本地通知、硬件返回键与自更新 APK | 放弃 React Native / Flutter（避免双套 UI）；放弃沿用旧包名 `com.liwakitchen.app`（新包名支持与现役「李娃私厨」同机并存核对） |
| **后端框架与包管理** | **Python 3.12+ + FastAPI (`>=0.115`) + Uvicorn + `uv`** | RESTful API、自动 OpenAPI 文档与 Pydantic v2 契约校验 | 放弃重写为 Node/Hono：Python FastAPI 生态成熟、`uv` 依赖锁定极快且可直接复用 `scrypt` 与测试模式 |
| **ORM 与数据库迁移** | **SQLModel (`>=0.0.24`, SQLAlchemy 2.0) + Alembic (`>=1.14`)** | 声明式领域模型、类型化查询、版本化 Schema 迁移 | 放弃继续堆砌裸 `sqlite3` 手写 SQL 与 `space_kv` 大 JSON 覆盖（字段演进脆弱、单条勾选需全表覆盖） |
| **数据库引擎** | **SQLite 3（WAL 模式，同步 SQLAlchemy `Session`）** | 个人自托管单文件高可靠持久层 | 放弃 PostgreSQL（多容器运维过重）；放弃 `aiosqlite`（见 `§4.1`，本地 WAL 同步查询更快且零 `MissingGreenlet` 坑） |
| **测试金字塔** | **Vitest 3 + pytest + httpx + Playwright** | 双域核心算法单测、后端 API/隔离测试与多视口端到端验收 | 放弃 Jest（与 Vite/ESM 配置割裂） |
| **容器与交付** | **Docker Compose（Nginx 1.27 + Python 3.12-slim）+ GitHub Actions** | 一键自托管部署与自动化 Android APK 打包 | 放弃 Kubernetes / Serverless（超出个人工作台复杂度） |

---

## 3. 前端技术架构选型详解

### 3.1 构建配置、路由与按需拆包（Vite 6 + React Router v7）

1. **必须修正 `vite.config.ts` 的 `base` 路径**：
   - 当前 `Theo/vite.config.ts` 遗留 `base: "./"`。接入 `BrowserRouter` 后，多级嵌套路由（如 `/recipes/abc/cook`）下相对路径 `./assets/...` 会错误解析为 `/recipes/abc/assets/...` 导致白屏 404。
   - **强制规范**：统一改为 `base: "/"`。Nginx SPA 回退（`try_files $uri $uri/ /index.html`）与 Capacitor 7 内置虚拟源（`http://localhost`）均原生完美支持 `base: "/"`。
2. **四级路由懒加载拆包边界（`React.lazy` + `Suspense`）**：
   - **公开登录包**：`/login`
   - **微信极简点菜包**：`/invite`（独立 chunk，**绝不引入**日历、时间线、四象限、`@dnd-kit` 与设置页代码，确保微信内置浏览器秒开且前端物理隔离个人效率逻辑）
   - **效率工作台包**：`/tasks`、`/calendar`（含 `TimelineView`）、`/matrix`、`/habits`、`/notes`
   - **厨房工作台与跟做包**：`/recipes`、`/recipes/:id`、`/recipes/:id/edit`、`/recipes/:id/cook`（`.cook-theme`）、`/tags`、`/events`、`/events/match`、`/kitchen`、`/settings`

### 3.2 样式体系与 UI 组件原语（Tailwind CSS v4 + `shadcn/ui`）

- **CSS-First Token 直连**：在 `src/index.css` 通过 `@import "tailwindcss";` 与 `@theme inline` 映射 [DESIGN.md](./DESIGN.md) 的全部变量（`:root` 浅色、`.dark` 深色、`.cook-theme` 深墨青跟做主题），无需 `tailwind.config.js`。
- **`shadcn/ui`（Radix UI）全面接管**：全站按钮、卡片、芯片、分段控件、弹窗（`Dialog`）、移动底部/侧边抽屉（`Sheet`）、聚餐日历速览（`Popover`）、下拉菜单（`DropdownMenu`）、选择器（`Select`）、开关（`Switch`）与复选框（`Checkbox`）统一使用 `src/components/ui/`，彻底淘汰原 `liwa-kitchen` 手写 `<dialog>` `ModalDialog`。
- **字体包瘦身**：彻底移除 `@fontsource/zcool-qingke-huangyou`，全站采用系统无衬线栈，首屏与 PWA 缓存体积直降数 MB。

### 3.3 状态管理、双层本地存储与同步队列（Zustand v5 + `idb-keyval` + `localStorage`）

退役 `src/store/useAppStore.tsx` 单体 Context，重构为 6 个按职责切分的 **Zustand v5** Store：

| Store | 职责范围 |
| :--- | :--- |
| `authStore` | 主理人登录状态、本人 API 令牌和私有忌口规则。点菜链接只在聚餐分享时取得 |
| `plannerStore` | 清单、任务（含跨日 `endDate` 与 `linkedEventId`）、习惯与打卡日志、5 秒同步撤销栈 |
| `noteStore` | 随手记、置顶、标签、图片引用和物品信息，按用户与服务器隔离快照和本地输入草稿 |
| `recipeStore` | 菜谱列表、分类标签、筛选条件（关键字 / 招牌 / 多选标签 / 草稿箱切换） |
| `kitchenStore` | 聚餐饭局、分区买菜清单、三温区虚拟冰箱、常备调料、超市动线分区与好友忌口规则 |
| `timerStore` | 跨页常驻烹饪倒计时队列（支持多锅并行、暂停、`+30秒`、`WakeLock`/本地通知联动） |
| `toastStore` | 全局统一轻提示（支持内嵌 5 秒「撤销」按钮回调） |

**双层客户端持久化边界规范：**

| 存储媒介 | 键名 / 空间 | 容量与特性 | 存放内容 |
| :--- | :--- | :--- | :--- |
| **`localStorage`** | `theo.theme`、`theo.auth.*`、`theo.server.origin`、`theo.ui.prefs`、`theo.invite.nickname` | 同步读取、严格 `<2KB` | 主题偏好（供 `index.html` 内联脚本在 React 挂载前同步注入 `.dark`，零白屏闪烁）、会话 Token 与基础用户信息、客户端运行时自定义服务器地址（APK/局域网调试）、侧栏/移动翻面记忆、好友点菜昵称 |
| **`IndexedDB`（`idb-keyval`）** | `theo:snapshot:planner`、`theo:snapshot:notes`、`theo:snapshot:kitchen`、`theo:sync:queue` | 异步大容量（数十至数百 MB） | 全站双域快照缓存（含多张压缩 JPEG 成品图 DataURL，彻底告别 `localStorage` 5MB `QuotaExceededError`）、持久化离线待同步写队列 |

**乐观更新、Store 绑定模式与同步流转：**
1. **React 19 + Zustand v5 绑定规范**：所有核心领域 Store（`authStore` / `plannerStore` / `recipeStore` / `kitchenStore` / `timerStore`）均通过 `zustand/vanilla` 的 `createStore` + `React.useSyncExternalStore(api.subscribe, () => sel(api.getState()), () => sel(api.getState()))` 封装，确保在 Vitest `renderToStaticMarkup` 服务端静态快照测试中也能准确读取 `.setState()` 后的实时状态；
2. 用户勾选或拖动任务时同步更新 Zustand，每条 5 秒撤销提示绑定具体操作。撤销时只恢复本次改动的字段，通过 `PATCH` 的 `ifCurrent` 校验预期值。若收到 409，客户端用服务端返回的任务纠正冲突字段。删除操作只记录被删条目与受影响任务的归属信息。
3. 异步写入 `idb-keyval` 快照缓存，并将幂等 REST 请求（`PUT / PATCH / DELETE`）追加至持久化 `theo:sync:queue`；
4. `apiRepository` 串行消费写队列。任务与清单只合并相邻的同键写入，任务创建后的普通编辑合入待发送的 `PUT`。带条件的撤销独立排队，保留原操作和撤销的先后顺序。断网时队列保存在 IndexedDB 中，网络恢复或切回前台自动续传。
5. 登录后通过单次 `GET /api/space/snapshot` 拉取最新双域状态，若本地队列为空则水合并刷新 IndexedDB 缓存。

### 3.4 跨端拖拽双引擎（`@dnd-kit` + 原生 `Pointer Events`）

彻底淘汰原效率前端仅限桌面浏览器的 HTML5 Native Drag & Drop（`draggable` / `onDragStart`），改为场景清晰的双引擎分工：

1. **`@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`**（离散卡片排序与跨容器投放）：
   - **覆盖场景**：任务列表排序与看板跨列拖拽（`TasksPage`）、待安排池拖入日历格（`CalendarPage`）、四象限跨象限拖拽改优先级（`MatrixPage`）、菜谱编辑页备菜碗与步骤排序（`RecipeEditPage`）、标签与买菜分区排序（`TagsManagePage`）。
   - **统一传感器配置**：
     - `MouseSensor({ activationConstraint: { distance: 5 } })`（鼠标移动 5px 即触发，不干扰点击勾选）；
     - `TouchSensor({ activationConstraint: { delay: 220, tolerance: 6 } })`（手机/Android APK 长按 `220ms` 触发拖拽，容差 `6px` 内允许手指微颤，彻底避免正常竖向滑屏误触）；
     - `KeyboardSensor`（方向键 + 空格键完整无障碍拖拽）。
2. **原生 `Pointer Events` + `setPointerCapture`**（连续二维像素级甘特交互）：
   - **覆盖场景**：`TimelineView` 跨日泳道时间线——整条任务跨日平移、跨泳道换清单/分组、左右边缘拖拽拉伸跨日天数（`ew-resize`）、空白轨道按下横拖直接新建跨日任务。
   - 统一监听 `onPointerDown` / `onPointerMove` / `onPointerUp`，配合 `touch-action: pan-y`（仅在明确抓住拖拽手柄或横移阈值达成后锁定手势），在桌面与 Android 触屏上均可稳定输出 `60fps` 丝滑跟手体验。

---

## 4. 后端、SQLModel ORM 与全新数据库架构

### 4.1 FastAPI + SQLModel + SQLAlchemy 2.0 + `uv`

- **依赖管理**：后端目录 `server/` 使用 `uv` 管理 `pyproject.toml` 与 `uv.lock`，Python 版本要求 `>=3.12`。
- **SQLModel 统一建模**：以 `SQLModel`（底层直接基于 `SQLAlchemy 2.0` 与 `Pydantic v2`）定义所有数据库表模型与 API 校验模型，彻底消除重复字段声明与手工 `dict` 拼装 SQL 的错误面。
- **为什么在嵌入式 SQLite WAL 下采用同步 `Session` 而非 `aiosqlite`**：
  - 本地磁盘 SQLite WAL 单次查询耗时通常在 `0.05–0.2ms`，`aiosqlite` 需把每条 SQL 投递到后台单工作线程队列再切换回事件循环，线程切换开销高于查询本身，且异步 SQLAlchemy 在访问关联属性时极易触发 `MissingGreenlet` 隐式懒加载异常。
  - 采用 **SQLAlchemy 2.0 同步 `Engine` + `Session` 依赖 + FastAPI 常规 `def` 路由（由 AnyIO 线程池调度）**，在个人并发量级下延迟更低、事务边界清晰，且与 **Alembic** 同步迁移上下文 100% 原生契合。

### 4.2 SQLite WAL 连接初始化参数

在 `server/app/db.py` 通过 SQLAlchemy `@event.listens_for(engine, "connect")` 对每条新建连接强制执行以下 PRAGMA，兼顾并发读写与数据安全：

```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
PRAGMA cache_size = -32000;
```

### 4.3 Alembic 版本化迁移规范

- `server/alembic.ini` 与 `server/alembic/env.py` 直接导入 `SQLModel.metadata`，支持 `uv run alembic revision --autogenerate -m "..."` 自动生成迁移脚本。
- **SQLite 关键配置**：在 `env.py` 中强制开启 `render_as_batch=True`（SQLite 原生 `ALTER TABLE` 不支持直接删列/改约束，Batch 模式通过临时表安全重建）。
- **启动自动化**：Docker 容器启动入口与本地 `dev` 启动前自动执行 `alembic upgrade head`，严禁在业务代码中散落手写 `ALTER TABLE`。

### 4.4 领域表与同步记录

摆脱旧版 `liwa-kitchen` 的 `space_kv` 万能键值堆砌与 `data_json` 双存后，全新 `data/theo.db` 采用清晰的领域关系模型：

| 所属域 | 表名 | 数据隔离粒度 | 核心字段与结构说明 |
| :--- | :--- | :--- | :--- |
| **鉴权域** | `users` | 全局 | `id`, `username` (UNIQUE), `role`（仅指定的 `owner` 可登录）, `password_salt`, `password_hash`, `planner_initialized` (bool，防清空后复生示例), `created_at`, `updated_at` |
| **鉴权域** | `sessions` | 按 `user_id` | `id`, `user_id` (FK), `token_hash` (UNIQUE), `expires_at`, `created_at`, `last_seen_at` |
| **鉴权域** | `api_tokens` | 按 `user_id` | `id`, `user_id` (FK), `name`, `token_prefix`, `token_hash` (UNIQUE), `expires_at`, `last_used_at`, `revoked_at` |
| **效率域** | `planner_lists` | 按 `user_id` 私有 | `id`, `user_id` (FK), `name`, `emoji`, `pastel`, `sections` (JSON `list[str]`), `sort_order`, `updated_at` |
| **效率域** | `planner_tasks` | 按 `user_id` 私有 | `id`, `user_id` (FK), `list_id`, `section`, `title`, `notes`, `start_date`, `end_date`, `start_time`, `duration_min`, `priority`, `done`, `done_at`, `linked_event_id` (FK → `meal_events.id`, `ON DELETE SET NULL`), `tags` (JSON), `subtasks` (JSON), `sort_order`, `updated_at` |
| **效率域** | `planner_habits` | 按 `user_id` 私有 | `id`, `user_id` (FK), `name`, `emoji`, `pastel`, `target`, `unit`, `logs` (每日次数), `before_fill` (补满前的部分进度), `sort_order`, `updated_at` |
| **效率域** | `planner_habit_operations` | 按 `user_id` 私有 | `user_id`、`habit_id`、`operation_id` 构成联合主键。`is_delete` 标识尚未撤销的删除。 |
| **随手记** | `notes` | 按 `user_id` 私有 | `user_id` 和 `id` 联合主键，另存 `version`、`text`、`images`、`tags`、`pinned`、`item`、`created_at`、`updated_at` |
| **厨房域** | `recipes` | 主理人私有 | `id`, `title`, `is_draft`, `is_signature`, `spice_level` (空或 1–3), `cover_image`, `note`, `tags` (JSON `list[str]`), `ingredient_bowls` (JSON 强校验分碗数组), `ingredients` (JSON 标准化食材列表), `steps` (JSON 强校验步骤含火候与计时), `sort_order`, `created_at`, `updated_at` |
| **厨房域** | `recipe_tags` | 主理人私有 | `name` (PK), `sort_order`, `created_at` |
| **厨房域** | `meal_events` | 主理人私有 | `id`, `title`, `event_type`, `meal_date`, `meal_slot`, `headcount`, `status` (`open`/`locked`/`done`), `ordered_dishes` (JSON), `invite_token` (可空), `guest_taboos` (JSON，可空), `sort_order`, `created_at`, `updated_at` |
| **厨房域** | `fridge_items` | 主理人私有 | `id`, `standard_name`, `zone` (`冷藏`/`冷冻`/`常温`), `urgent` (bool), `note`, `created_at`, `updated_at`（**独立行级 CRUD，告别整包覆盖**） |
| **厨房域** | `shopping_items` | 主理人私有 | `id`, `standard_name`, `display_amount`, `category`, `checked` (bool), `is_staple` (bool), `is_manual` (bool), `sources` (JSON), `sort_order`, `updated_at`（**独立行级勾选/调量/事务一键入冰箱**） |
| **厨房域** | `kitchen_settings` | 主理人私有（单行配置） | `id` (`"default"`), `active_event_id`, `pantry_staples` (JSON), `aisle_categories` (JSON), `ingredient_zone_map` (JSON), `quick_misc_items` (JSON), `quick_fridge_picks` (JSON), `friend_taboos` (JSON), `updated_at` |

> **JSON 列使用纪律**：仅将与聚合根同生共死的强内聚值对象列表（如单道菜的 `ingredient_bowls` / `steps`、单条任务的 `subtasks` / `tags`）存为 SQLAlchemy `JSON` 列，并统一经由 Pydantic v2 模型校验后再入库；凡需要独立查询、单行状态切换或跨模块关联的实体（任务、冰箱食材、买菜项、饭局、菜谱），一律建模为独立一等关系表。

迁移 `0004` 保留历史打卡，新增补满前的次数和操作去重记录。升级时先更新服务端，再更新网页及 Android 客户端。旧版整条 `PUT` 与现有日志不一致时会返回 409。

随手记使用 `PUT /api/notes/{id}` 新建和修改，`DELETE /api/notes/{id}` 删除。每次保存生成新的 `version`，编辑和删除须附带 `ifCurrent.version`。客户端按顺序重试，服务端对同版本重放直接返回成功，遇到其他设备修改时返回 `409 EDIT_CONFLICT`。快照和全站 JSON 顶层的 `notes` 使用相同结构。已保存图片通过受保护的 `/api/media` 文件引用读取。

习惯操作按发生顺序单独排队。每日 `PATCH` 带 `day`、`action` 和可重试的 `operationId`，动作包括 `increment`、`clear`、`fill`、`undoFill`。服务端在一个 SQLite 写事务中读取当前次数、应用动作并登记操作编号。客户端用该习惯最后一次写入的响应校准进度。删除时传入 `operationId`，撤销时用 `PUT` 的 `restoreOf` 匹配本次删除。已删除习惯的打卡返回 `404 HABIT_DELETED`。

<a id="access"></a>
### 4.5 主理人鉴权和按场次分享

[产品权限表](./THEO_PLAN.md#access)定义可见内容，[用户指南](./USER_GUIDE.md)说明操作。开发时请把每个新增业务页面和接口默认放在主理人权限内。

#### 验证唯一主理人

- 空库可通过 `THEO_ADMIN_USER` 与 `THEO_ADMIN_PASSWORD` 预建账号。也可显式设置 `THEO_SETUP_KEY`，此时 `GET /api/auth/bootstrap` 返回 `needsBootstrap=true`。`POST` 必须带正确的 `setupKey`，未配置或错误返回 `403`。SQLite 写事务串行检查空库，已有用户返回 `409`。不提供注册、列举、增删成员接口。
- `services.get_owner` 只接受唯一的 `owner`。旧库存在多名主理人时，部署者必须用 `THEO_ADMIN_USER` 精确指定登录名，否则拒绝登录。旧成员数据原样保留。密码登录、既有会话和 API 令牌均校验同一主理人身份，历史成员凭据也不能读取内部数据。
- `RequireAuth` 保护内部页面，含 `/events/match` 与无导航跟做页。`authStore.initApp` 先向服务端校验会话，再加载 IndexedDB 快照和队列。无法联网时，网页保持锁定，Android 只在本机授权有效且通过系统验证后读取原账号快照。退出登录清除本机凭据和当前空间的快照。内部 API 统一依赖 `require_auth`，缺少有效身份返回 `401`。
- 密码使用 scrypt，会话和 API 令牌只存 SHA-256 摘要。`/health` 和 `/api/health` 只返回 `{"ok":true}`，不暴露业务计数。FastAPI 文档及 OpenAPI 路由默认关闭。

#### Android 离线解锁

- 登录、会话和完整快照返回凭证的 `expiresAt`。Android 每次成功同步会更新本机验证时间。上限为 7 天，同时受凭证本身的有效期限制。旧服务器未返回到期信息时，需通过一次提供到期时间的登录或同步启用。
- `OfflineUnlock` 插件通过 Android 系统验证身份，Android 11 起允许强生物识别或设备凭据，较早系统使用安全锁屏确认。App 不接收锁屏密码。系统验证保护 App 的离线入口，沿用应用私有存储中的 IndexedDB，未单独加密快照。
- 服务器地址与主理人 ID 共同决定快照和队列的键。原会话在线验证通过后才接收旧版未分区的缓存。离线解锁时暂停请求队列，重连先验证原主理人，再发送修改并拉取新快照。远程撤销在重新联网时生效。明确的访客响应、401 或 403 不可转入离线解锁。凭证失效后保留原空间的待同步修改，重新登录后续传。

#### 邀请生命周期和接口

迁移 `0003` 给 `meal_events` 增加可空的 `invite_token` 和 `guest_taboos`。旧聚餐保持未分享。旧 `kitchen_settings.invite_token` 仅作为兼容列保留，代码不再读取它来鉴权。导入旧库也不会启用旧链接。创建和复刻聚餐时不接受来自客户端的分享凭据。

| 请求 | 验证与行为 |
| --- | --- |
| `POST /api/events/{id}/invite` | 主理人在线操作，要求 `gathering` 且 `open`。在事务中生成或复用本场令牌，返回 `eventId`、`inviteToken`。前端拼成 `/invite?eventId=…&token=…` |
| `DELETE /api/events/{id}/invite` | 主理人撤销当前场次。清空令牌并保留已点内容，再次分享时生成新值 |
| `PATCH /api/events/{id}/status` | 主理人只提交 `status`。服务端读取最新订单并切换状态，避免旧页面截单覆盖新菜。`locked` 保留只读链接，`done` 清空令牌 |
| `GET /api/invite?eventId=…` | `X-Invite-Token` 请求头携带本场令牌。只返回 `ok`、`event`、`recipes`、`tags` |
| `POST /api/invite/orders` | JSON 携带 `eventId`、`inviteToken`、`recipeId`、`orderedBy`，仅支持 `orderOrSecond`。按昵称切换点菜或附议，不接受改份数、备注或删除整道菜的操作 |
| `POST /api/invite/taboos` | JSON 携带 `eventId`、`inviteToken`、`tabooRule`。只写本场 `guest_taboos`，返回 `ok`，不返回任何忌口明细 |
| `GET /api/media/{filename}` | 主理人凭 Bearer 读取。好友用 `eventId` 查询参数及 `X-Invite-Token` 请求头，仅可读取非草稿菜品当前引用的封面 |

- `routers/invite.py` 的 `shared_event` 校验场次、类型、状态和令牌。缺少有效组合、撤销、归档或已删除都拒绝访问。读取错误统一返回 `404`，已截单的写入返回 `409`，缺失必需 JSON 字段或额外操作返回 `422`。不使用 `active_event_id` 兜底，不自动创建聚餐。SQLite 使用 `BEGIN IMMEDIATE` 串行处理点菜、截单和撤销。
- `_menu_event` 与 `_menu_recipe` 只组装允许外发的字段。聚餐只含本场 ID、标题、日期、餐次、状态以及菜品 ID、点菜昵称、份数。菜品只含 ID、名称、封面、辣度、分类和食材名称。排除草稿和失效菜品，分类从可点菜品推导。禁止在这里复用内部快照或完整菜谱序列化。
- `/invite` 不执行工作台初始化。即使本机已登录，访客页面也不附带主理人凭据。分享、撤销、聚餐状态变更和好友写入须联网，不排入普通离线写队列。浏览器上的「确定点餐」仅改变当前页面状态。
- 邀请链接为持有即授权。昵称仅用于联名，不能验证真人身份，同名会视为同一人。为支持重复复制，数据库保留当前可用令牌，常规快照只含 `inviteActive`。保护好数据库、备份和完整链接。使用 HTTPS，网关日志只记录路径，不记录查询串、请求头和提交正文。文档页设置 `no-referrer`，API 响应均为 `no-store`。

#### 回归验证

在仓库根目录运行 `pnpm test` 和 `pnpm build`，在 `server` 目录运行 `uv run pytest -q`。后端用临时 SQLite 数据库覆盖旧账号、未分享、跨场次、读写白名单、封面、撤销及归档。手动验收使用两个独立浏览器会话。由主理人创建两场聚餐，好友只打开第一场的链接。确认主理人切换场次不影响链接，好友点菜后主理人直接截单能保留新菜，撤销再分享后旧链接持续失效。

### 4.6 服务端独立媒体存储（`data/media/`）

- 菜谱成品图在前端经 Canvas 压缩（宽 `≤960px` JPEG，quality `0.78`）后通过 `POST /api/media`（`multipart/form-data`）上传，服务端按内容哈希去重落盘至 `data/media/{sha256}.jpg`；
- `recipes.cover_image` 保存相对路径。`RecipeCover` 只对应用自己的媒体路径携带凭据，读取成功后创建临时 Blob URL，卸载时释放。服务端校验读取权限并返回 `Cache-Control: no-store`。
- 迁移数据库时一并备份和恢复 `data/media/`，以保留封面文件。

### 4.7 示例数据和旧库迁移

开发环境可通过 `THEO_SEED_DEMO` 控制示例数据。生产 Compose 默认关闭。`POST /api/space/demo/clear` 和 `POST /api/space/demo/restore` 仅限主理人，支持全部、日程或厨房范围。

从旧厨房迁移前先制作独立 SQLite 快照。用 `python -m app.import_liwa` 将快照导入新的目标文件，按 [README](../README.md) 检查主理人登录、菜谱、聚餐和媒体。上线后重新分享仍需点菜的场次。

---

## 5. 多端容器、原生插件与微信生态适配

### 5.1 Web PWA（`vite-plugin-pwa` + Workbox）

- `manifest` 全量切换为 Theo 与 [DESIGN.md](./DESIGN.md) 视觉规范：`name: "Theo"`、`short_name: "Theo"`、`theme_color: "#2BB7BA"`、`background_color: "#F5F8FA"`、`display: "standalone"`。
- Workbox 缓存边界：
  - `assets/*` 带内容哈希的 JS/CSS/SVG：强缓存（`CacheFirst`）；
  - `sw.js`、`manifest.webmanifest`、`index.html`：Nginx 响应 `no-cache`，确保发版秒级更新；
  - `/api/*` 与 `/downloads/*`：显式加入 `navigateFallbackDenylist` 且绝不进入 SW 缓存。

### 5.2 Capacitor 7 Android APK（`com.graythorn.theo`）

- **全新独立包名**：`appId: "com.graythorn.theo"`、`appName: "Theo"`。安装到手机后可与现役「李娃私厨」（`com.liwakitchen.app`）同机并存，方便日后核对功能与数据后再卸载旧版。
- **运行时服务器地址配置（零硬编码 IP）**：登录页与 `/settings` 提供「服务器地址（Server Origin）」配置项，持久化于 `localStorage`（`theo.server.origin`）；构建期支持通过环境变量 `VITE_DEFAULT_SERVER_ORIGIN` 注入默认预填值（Web PWA 留空走同源 `/api`），源码中彻底剔除任何公网 IP 硬编码，方便更换域名或局域网调试免重打 APK。
- **设备能力统一适配层（`src/adapters/device.ts`）**：
  - 屏幕常亮：Android 原生 `@capacitor-community/keep-awake` / Web 端 `navigator.wakeLock`（含 `visibilitychange` 自动重新申请）；
  - 触觉反馈与响铃：Android `@capacitor/haptics` + `@capacitor/local-notifications`（`iconColor: "#2BB7BA"`，`allowWhileIdle: true` 确保锁屏炖汤准点响铃）/ Web 端 Web Audio API 合成和弦提示音；
  - 硬件返回键：`@capacitor/app` 监听 `backButton`，依次关闭弹窗/抽屉 → 退出跟做页 → 路由回退 → 首页二次确认退出；
  - 图片前端压缩：Canvas 将菜谱成品图统一压缩至宽 `≤960px` JPEG（quality `0.78`）后上传 `POST /api/media`。
- **原生自更新插件迁移**：将原 `AppUpdaterPlugin.java` 迁入 `android/app/src/main/java/com/graythorn/theo/AppUpdaterPlugin.java` 并在 `MainActivity.java` 注册，自更新仓库标识切换为 `GraythornThanks/Theo`（以自托管 `${serverOrigin}/downloads/version.json` 为主更新源），延续 `Bearer` 鉴权下载、进度推送、SHA-256 校验与 `REQUEST_INSTALL_PACKAGES` 一键安装闭环。

---

## 6. 标准依赖清单基准

### 6.1 前端融合后根工程 `package.json` 依赖基准

```json
{
  "dependencies": {
    "@capacitor-community/keep-awake": "^7.0.0",
    "@capacitor/android": "^7.2.0",
    "@capacitor/app": "^7.0.1",
    "@capacitor/core": "^7.2.0",
    "@capacitor/haptics": "^7.0.1",
    "@capacitor/local-notifications": "^7.0.1",
    "@dnd-kit/core": "^6.3.1",
    "@dnd-kit/sortable": "^10.0.0",
    "@dnd-kit/utilities": "^3.2.2",
    "@radix-ui/react-checkbox": "^1.1.4",
    "@radix-ui/react-dialog": "^1.1.6",
    "@radix-ui/react-dropdown-menu": "^2.1.6",
    "@radix-ui/react-popover": "^1.1.6",
    "@radix-ui/react-select": "^2.1.6",
    "@radix-ui/react-slot": "^1.1.2",
    "@radix-ui/react-switch": "^1.1.3",
    "@radix-ui/react-tooltip": "^1.1.8",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "idb-keyval": "^6.2.1",
    "lucide-react": "^0.511.0",
    "react": "^19.1.0",
    "react-dom": "^19.1.0",
    "react-router-dom": "^7.6.1",
    "tailwind-merge": "^3.0.2",
    "zustand": "^5.0.5"
  },
  "devDependencies": {
    "@capacitor/cli": "^7.2.0",
    "@playwright/test": "^1.65.2",
    "@tailwindcss/vite": "^4.1.7",
    "@types/node": "^22.15.21",
    "@types/react": "^19.1.12",
    "@types/react-dom": "^19.1.5",
    "@vitejs/plugin-react": "^4.5.0",
    "tailwindcss": "^4.1.7",
    "typescript": "^5.8.3",
    "vite": "^6.3.5",
    "vite-plugin-pwa": "^1.0.0",
    "vitest": "^3.1.4"
  }
}
```

### 6.2 后端 `server/pyproject.toml` 依赖基准

```toml
[project]
name = "theo-api"
version = "1.0.0"
description = "FastAPI + SQLModel + Alembic + SQLite WAL backend for Theo"
requires-python = ">=3.12"
dependencies = [
    "fastapi>=0.115.0",
    "uvicorn[standard]>=0.32.0",
    "sqlmodel>=0.0.24",
    "sqlalchemy>=2.0.36",
    "pydantic>=2.10.0",
    "pydantic-settings>=2.7.0",
    "alembic>=1.14.0",
    "python-multipart>=0.0.18",
]

[dependency-groups]
dev = [
    "pytest>=8.3.0",
    "httpx>=0.28.0",
]

[tool.pytest.ini_options]
testpaths = ["tests"]
pythonpath = ["."]
```

---

## 7. 测试金字塔与部署运维栈

### 7.1 四层自动化质量门禁

1. **静态类型门禁**：前端 `pnpm typecheck`（`tsc --noEmit`，`strict: true`），后端 Pydantic v2 + SQLModel 严格模型校验。
2. **前端纯逻辑单测（Vitest 3）**：覆盖效率域（跨日 NLP 自然语言解析、农历、泳道防重叠排布）与厨房域（物理分碗解析、食材聚合缩放、冰箱可做匹配、忌口规则冲突、步骤行内计时提取）。
3. **后端接口与迁移测试（pytest + httpx）**：每个测试使用独立临时 SQLite 文件并跑通 `alembic upgrade head`，覆盖鉴权与限流、主理人身份校验、旧成员会话拒绝、按场次分享与撤销、受保护的封面、厨房行级 CRUD、`MealEvent` 与任务联动外键约束，以及 `/api/invite/*` 严禁泄露任何 `planner_*` 数据的安全用例。
4. **端到端浏览器验收（Playwright）**：覆盖桌面 `1440×900` 与移动 `390×844` 双视口、深浅模式与 `.cook-theme` 跟做模式、跨页 `GlobalTimerBar` 计时延续、聚餐排入时间线联动与 `/invite` 免登录点菜。

### 7.2 容器化部署与 CI 流水线

- 仓库根目录的 `compose.yaml` 定义 `api` 与 `web` 两个服务。`api` 在容器内监听 `3001`，启动时自动升级数据库，默认挂载 `./data:/data`，用 `/health` 检查服务。`web` 使用 Nginx 托管 `dist/` 并反向代理 `/api/`。默认映射 `18088:80`，可用 `THEO_WEB_PORT` 调整。
- **Android APK CI（`.github/workflows/build-android-apk.yml`）**：Ubuntu Runner + Node 22 + pnpm 12 + Temurin JDK 21，执行 `pnpm test && CAPACITOR_BUILD=1 pnpm build && npx cap sync android && ./gradlew assembleDebug`，产出 `theo-android-apk` 构件与发布元数据。

---

## 8. 明确退役与禁止引入清单

为防止历史代码回潮与依赖膨胀，以下技术项在 Theo 仓库中**明确退役或禁止引入**：

1. **禁止引入 `@fontsource/zcool-qingke-huangyou` 或其他中文字体包**：全站统一系统无衬线栈，避免数 MB 静态字体切片拖慢 PWA 与微信 `/invite` 首屏。
2. **退役效率域单体 React Context（`useAppStore.tsx`）**：全面迁移至模块化 Zustand v5 Store，消除跨模块状态耦合与全树重渲染。
3. **退役效率域 HTML5 Native Drag & Drop（`draggable` / `dataTransfer`）**：统一迁移至 `@dnd-kit`（离散排序/跨容器）+ `Pointer Events`（时间线连续手势），保障桌面与 Android 触屏体验一致。
4. **禁止将菜谱列表、成品图或任务全量快照塞入 `localStorage`**：所有大体积缓存与离线队列强制落 `IndexedDB`（`idb-keyval`）。
5. **退役旧版 `liwa-kitchen` 裸 `sqlite3` 手写 SQL 与 `space_kv` 万能 JSON 覆盖写入**：全部由 SQLModel 领域表 + Alembic 迁移脚本接管。
6. **开发阶段禁止直接拷贝或强耦合 `liwa-kitchen/data/kitchen.db`**：先以干净架构与 Demo Seed 跑通全链路，历史数据迁移延后由独立脚本触发。
7. **禁止引入重型图表库（ECharts / Chart.js）与重型富文本编辑器**：日历热力图、习惯进度环、柱状图与菜谱分碗表单保持轻量原生 SVG + Radix 原语实现，守住包体上限。
8. **禁止引入客户端重型同步引擎（RxDB / ElectricSQL / CRDT）**：个人单机 SQLite 场景下，单次快照水合 + 串行幂等队列在复杂度与可靠性之间达到最优解。
