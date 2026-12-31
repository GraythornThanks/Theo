# Theo

[下载最新版 Android 安装包](https://github.com/GraythornThanks/Theo/releases/latest/download/theo.apk) · [查看发布说明与校验值](https://github.com/GraythornThanks/Theo/releases/latest)

**Theo 是李娃的单账号个人空间。** 日程、随手记和厨房内容仅主理人登录后可见。唯一可免登录访问的业务页面是李娃主动分享的本场点菜页。好友请直接打开收到的完整链接。

[用户指南](./docs/USER_GUIDE.md) · [产品规则与验收](./docs/THEO_PLAN.md#access) · [开发与接口约定](./docs/TECH_STACK.md#access)

首次打开时，请在登录页确认服务器地址。自建服务可在「服务器连接设置」中填写完整地址，无需追加 `/api`。Theo 使用独立的应用包名，迁移后可用原厨房主理人账号登录。

个人效率（Planner）与私厨生活（Kitchen）一体化全栈工作台，基于 **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + shadcn/ui (Radix UI) + Zustand v5 + IndexedDB** 与 **FastAPI + SQLModel + Alembic + SQLite WAL** 构建，支持 **Web PWA** 与 **Capacitor 7 Android APK（`com.graythorn.theo`）**。全站视觉严格遵循 [DESIGN.md](./docs/DESIGN.md)（**Icemint Contour v2.0**）设计系统。

## 已实现功能（Phase 1–4 已完成）

### 效率域（Planner）
- **任务管理（`/tasks`）**：今日安排进度头卡（Icemint 轮廓插画与农历）、自然语言速记解析（支持 `明天 持续3天 接口联调 #发布 !高`、`12月15日-12月18日`、`周二到周五`）、自定义清单（列表 / `@dnd-kit` 跨端看板双视图）、分组折叠、子任务与标签、5 秒同步撤销栈。
- **日历与跨日泳道时间线（`/calendar`）** 在电脑网页版提供「月」「周」「3 日」「时间线」，移动网页版和 Android App 保留「日程」列表。时间线支持拖动任务改期、跨泳道改组、拉伸起止日期和拖选空白区域创建任务。
- **四象限矩阵（`/matrix`）** 按优先级展示全部未完成任务，包括未设日期的任务。拖到其他象限即可调整优先级。
- **习惯打卡（`/habits`）**：7 天进度环、单次与多次计数习惯（如喝水 8 杯）、薄荷色详情头图、2×2 马卡龙统计卡与月度补卡热力图。

### 随手记（`/notes`）
日程和厨房都能打开随手记。正文、照片、截图和链接可一起保存，支持标签、置顶、全文搜索和按内容类型筛选。可以从记录创建待办、日历事件、菜谱草稿或想学的菜，也可以给原记录补充物品信息。Android 支持从系统分享菜单接收内容，确认后才保存。

### 厨房域（Kitchen）
- **私房菜本与分碗编辑（`/recipes`、`/recipes/:id`、`/recipes/new`、`/tags`）**：容器查询响应式卡片网格、四色物理备菜碗（`Bowls`）与调料台、粘贴整篇菜谱文本自动拆解、成品图前端压缩 + `POST /api/media` 内容哈希去重上传、`@dnd-kit` 分碗/步骤/分类拖拽排序、随机抽菜弹窗。
- **无导航暗色常亮跟做（`/recipes/:id/cook`）**：独立 `.cook-theme` 深墨青高对比防油污界面、屏幕常亮（Web `WakeLock` / Capacitor `KeepAwake`）、卡片流与单步大字翻页双模式、行内可点击倒计时标签联动跨页常驻 `GlobalTimerBar`。
- **聚餐与点菜**。李娃在 `/events` 管理聚餐、分享或撤销链接，在 `/events/match` 自己选菜。好友凭 `/invite?eventId=…&token=…` 查看本场菜单、点菜、附议、报忌口及确认后加菜。截单后只读，归档后链接失效。
- **采购清单与三温区虚拟冰箱（`/kitchen?tab=shopping|fridge`）** 支持按超市动线分组，按聚餐核对食材差异、扣除已买和可换算库存、保留手动加项并撤销更新（`POST /api/kitchen/shopping/reconcile`）。支持单项或批量加入调料架、冰箱（`POST /api/kitchen/shopping/put-away`）。冰箱支持冷藏、冷冻、常温分区、临期标记与「用冰箱里的能做」配菜匹配。

### 统一壳层、安全与系统设置（`/settings`）
- **一体化导航壳层**：桌面端 `68px` 分区导航轨（`1–8` 跨模块快捷键 + 在线同步状态点）；移动端「效率 ⇄ 厨房」双面底栏，并在 `/recipes/*`、`/events/match`、`/tags` 二级子流自动隐藏底栏以让位页面底部操作栏。
- **Android 离线解锁**。已联网同步的手机可通过系统锁屏或指纹离线打开，查看菜谱、跟做、打卡和记录待办或随手记。有效期最长 7 天，联网后核对账号再补传。详见[离线使用说明](./docs/USER_GUIDE.md#在-android-上离线使用)。
- **前台自动同步**。主理人页面每 5 秒检查空间版本（`GET /api/space/snapshot?since=…`），版本相同只返回确认信息。恢复连接后先补传排队的修改。设置中可查看上次同步和待同步数量。
- **主理人账号**。支持修改密码、管理本人的访问令牌和设置服务器地址。没有注册、添加成员或通用邀请入口。
- **示例数据一键清空与恢复**：在 `/settings` 提供 **「清空示例数据」** 与 **「恢复示例数据」** 按钮（`POST /api/space/demo/clear` & `restore`），支持按 `全部（日程 + 厨房） / 仅日程 / 仅厨房` 范围操作，**完整保留用户自建的所有任务、清单、菜谱与记录**。
- **全站备份与客户端更新**：支持 `TheoBackupBundle` v2 全站 JSON 备份导出、Markdown 食谱集导出、兼容旧版 `liwa-kitchen` v1 / `Recipe[]` / 日程 v1 JSON 导入，以及 Android APK 版本检测与签票下载更新。

## 工程目录速览

```text
Theo/
├── src/
│   ├── adapters/           # storage.ts (IndexedDB + localStorage), apiRepository.ts, device.ts, updater.ts
│   ├── stores/             # Zustand v5 Stores: auth / planner / recipe / kitchen / timer / toast
│   ├── core/kitchen/       # 食材词典、文本拆解、分量缩放、买菜聚合、冰箱匹配、忌口检测、行内计时、v2 备份
│   ├── lib/                # 日程跨日 NLP、农历、泳道防重叠排布
│   ├── components/         # ui/ (shadcn/ui), contour/, shell/, planner/, kitchen/
│   ├── pages/              # planner/, kitchen/, public/ (LoginPage, lazy InvitePage), settings/
│   └── __tests__/          # Vitest 双域单测与 SSR 渲染验收
├── server/                 # FastAPI + SQLModel + Alembic + SQLite WAL (uv 管理)
│   ├── alembic/            # 领域表和同步记录的迁移脚本
│   ├── app/                # models/, schemas/, routers/, seed.py, services.py, security.py
│   └── tests/              # pytest + httpx 后端 API、迁移与零信任隔离测试
├── public/                 # PWA 图标资源
├── data/                   # （gitignored）SQLite WAL 数据库 theo.db 与媒体文件 data/media/
├── docs/
│   ├── USER_GUIDE.md       # 李娃与好友使用指南
│   ├── THEO_PLAN.md        # 产品规则与实施计划
│   ├── TECH_STACK.md       # 开发文档与接口约定
│   └── DESIGN.md           # 视觉与交互设计规范
└── README.md               # 项目入口、部署与文档索引
```

## 本地全栈开发

### 1. 启动后端（FastAPI + SQLite WAL）

```bash
cd server
uv sync
# 仅在新库首次启动时设置。终端中显示的密钥只供主理人使用。
export THEO_SETUP_KEY="$(uv run python -c 'import secrets; print(secrets.token_urlsafe(32))')"
printf '%s\n' "$THEO_SETUP_KEY"
uv run uvicorn app.main:create_app --factory --host 127.0.0.1 --port 3001 --reload
```

首次启动自动迁移 `data/theo.db`。打开前端，在登录页输入初始化密钥，创建唯一的主理人账号。也可在空库启动前同时配置 `THEO_ADMIN_USER` 和 `THEO_ADMIN_PASSWORD` 直接预建账号。两种方式任选一种。都未配置时，空库不会开放注册。已有账号的数据库直接登录即可，设置密钥不会重置现有账号。

### 2. 启动前端（Vite 开发服务）

```bash
pnpm install
pnpm dev                    # 默认监听 http://localhost:5173（代理 /api -> http://127.0.0.1:3001）
```

### 常用环境变量

| 变量名 | 作用 | 默认值 |
| :--- | :--- | :--- |
| `THEO_DB_FILE` | 后端 SQLite 数据库文件 | `../data/theo.db` |
| `THEO_DATA_DIR` | Compose 映射到容器 `/data` 的宿主机目录 | `./data` |
| `THEO_SEED_DEMO` | 空库启动是否自动写入示例数据（`1` / `0`） | `1` |
| `THEO_ADMIN_USER` / `THEO_ADMIN_PASSWORD` | 新库启动时预建主理人账号。旧库有多名主理人时用 `THEO_ADMIN_USER` 指定唯一登录名 | 留空 |
| `THEO_SETUP_KEY` | 仅在空库启用带密钥的网页初始化，完成后可移除 | 留空，关闭网页初始化 |
| `VITE_DEFAULT_SERVER_ORIGIN` | 客户端默认预填后端地址（Android 打包用） | 留空（Web 走同源 `/api`） |
| `VITE_PUBLIC_WEB_ORIGIN` | 生成好友点菜 `/invite` 外链使用的公开域名 | 当前浏览器 `origin` |

## Docker 部署与旧库迁移

在与目标主机架构一致的 Linux 上准备 Web 和 Python 3.12 依赖，需要 pnpm、uv 和 pip。镜像构建使用已校验的离线依赖。API 只在 Compose 网络内提供服务，Nginx 默认监听 `18088`，可用 `THEO_WEB_PORT` 更改。生产配置关闭示例数据。新库先按上节设置初始化密钥或主理人账号密码，再启动 Compose。请在受信任的终端配置，勿将密钥写进前端环境变量或提交到 Git。

对外分享时请使用好友可访问的 HTTPS 站点，确保前端和 `/api` 指向同一实例。只对外发布 Web 服务，勿把数据目录、备份或开发服务器直接对外开放。

```sh
./deploy/prepare.sh
export THEO_UID="$(id -u)" THEO_GID="$(id -g)"
mkdir -p -m 700 data
docker compose build
# 迁移旧站时，先完成下方导入，再启动服务。
docker compose up -d --wait
curl -fsS http://127.0.0.1:18088/api/health
```

从 liwa-kitchen 迁移时，先停止旧站写入，用 SQLite 的 `.backup` 或 Python `Connection.backup()` 生成独立快照，避免遗漏 WAL 中的记录。将快照放在仓库外，按以下命令在首次启动前导入。导入器只接受新目标文件，检查数据库完整性与外键，并保留账号、会话、访问令牌、菜谱、点菜与厨房设置。旧站本地未同步到服务器的内容需要单独导出。

```sh
docker compose run --rm --no-deps -v "/absolute/path/kitchen-backup.db:/source.db:ro" \
    api python -m app.import_liwa /source.db /data/theo.db
```

**升级提示**。升级前先备份数据库和媒体文件。迁移 `0003` 不会自动分享已有聚餐。旧版通用点菜链接全部失效，请更新前后端后从对应聚餐重新分享。历史成员记录保留，其密码、会话与访问令牌不再授予访问权限。旧库有多名主理人时需用 `THEO_ADMIN_USER` 指定其中一人。

验收时核对记录数量、聚餐明细与账号登录。若需回滚，先停止 Theo，备份新库并处理切换后的新增记录，再启动原服务。保留旧站数据目录和快照，避免用旧库直接覆盖新库。

## Android 发布

使用 JDK 21、Android SDK 35 与 Build Tools 35.0.0。在 `package.json` 同步递增 `version` 和 `androidVersionCode`。在仓库外的 `THEO_SIGNING_DIR` 下保管同一套发布密钥 `theo.p12`（别名 `theo`）与 `store.pass`，默认目录为 `~/.local/share/theo/android-signing`。需安全备份这两个文件才能持续发布覆盖安装包。

```sh
pnpm install --frozen-lockfile
VITE_DEFAULT_SERVER_ORIGIN=https://theo.example.org \
VITE_PUBLIC_WEB_ORIGIN=https://theo.example.org ./deploy/build-apk.sh
```

脚本将静态资源单独输出至 `dist-android/`，签名并验证 `dist-release/theo.apk`。请安装 Android SDK Command-line Tools（latest），脚本会用其中的 `apkanalyzer` 核对 APK 里注册的更新插件，并检查安装权限。推送源码后，将唯一的 `theo.apk` 附加到对应的 `v主版本.次版本.修订号` 正式 Release。发布工作流下载最新版，验证 SHA-256、签名、包名与版本，再清理较旧正式版本的 Theo APK。仅包含旧安装包的 Release 会被移除，Git 标签及其他附件保留。

应用内更新从当前 API 服务器的 `/downloads/version.json` 读取版本信息。同步发布同源 `/downloads/theo.apk` 和包含 `version`、`versionCode`、`sha256`、`apkUrl` 的版本文件。更新插件会核对文件摘要、包名、签名和版本，再请求系统安装。v0.2.3 及更早版本需要[手动覆盖安装一次](./docs/USER_GUIDE.md#更新-android-客户端)。

## 测试与构建

```bash
# 前端类型检查、单测（37 项）与生产构建
pnpm typecheck
pnpm test
pnpm build

# 后端全量测试（含 liwa-kitchen 导入、鉴权、媒体与用户隔离）
cd server && uv run pytest -v
```

## 文档索引与路线图进度

- [李娃与好友使用指南](./docs/USER_GUIDE.md)
- 视觉设计规范：[DESIGN.md](./docs/DESIGN.md)（Icemint Contour v2.0）
- 技术选型与架构规范：[TECH_STACK.md](./docs/TECH_STACK.md)
- 全栈融合与实施路线图：[THEO_PLAN.md](./docs/THEO_PLAN.md)
  - ✅ **Phase 1**：FastAPI + SQLModel + Alembic 12 表后端与全套 REST API
  - ✅ **Phase 2**：Icemint Contour v2.0 底座、双层缓存、鉴权与 `TheoShell`
  - ✅ **Phase 3**：效率四模块迁移、`@dnd-kit` + `Pointer Events` 跨端拖拽与云同步
  - ✅ **Phase 4**：私房厨房全模块、暗色跟做、零信任 `/invite`、统一 `/settings` 与示例数据清/恢
  - ⏳ **Phase 5**：聚餐 ↔ 日历/时间线跨模块联动与「今日安排」厨房摘要卡
  - 🚧 **Phase 6**：已提供 Capacitor 7 Android APK 工程和 Docker Compose 部署编排，完整 Playwright E2E 验收待补充
