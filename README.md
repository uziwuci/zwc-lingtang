# 张伟城赛博灵堂 / 电子纪念馆

纯前端（HTML / CSS / ES Modules） + **Cloudflare Pages Functions** + **Cloudflare D1** 的朋友间整活纪念馆网站，零打包依赖、首屏秒开，支持直接部署至 Cloudflare Pages。

## 目录结构

```text
cyber-memorial/
├── public/                     # Cloudflare Pages 静态输出目录
│   ├── index.html              # 主灵堂页面（无任何后台跳转入口）
│   ├── config.js               # 可修改文案、挽联、照片聚焦与背景音乐配置
│   ├── portrait.jpg            # 遗像静态资源（可自行替换）
│   ├── bgm.mp3                 # （可选）自行放入哀乐或唢呐音频即可生效
│   ├── css/
│   │   ├── style.css           # 主页面黑金庄重样式与动画
│   │   └── admin.css           # 后台控制台样式
│   ├── js/
│   │   ├── app.js              # 主页面互动、Canvas、Bgm、留言墙逻辑
│   │   └── admin.js            # 后台鉴权、统计修改、审核与屏蔽词逻辑
│   └── admin/
│       └── index.html          # 隐藏管理后台入口（直接访问 /admin）
├── functions/                  # Cloudflare Pages Functions API 路由
│   └── api/
│       ├── stats.js            # GET /api/stats
│       ├── incense.js          # GET/POST /api/incense
│       ├── messages.js         # GET/POST /api/messages
│       └── admin/
│           ├── login.js        # POST /api/admin/login
│           ├── logout.js       # POST /api/admin/logout
│           ├── session.js      # GET /api/admin/session
│           ├── stats.js        # GET/PUT /api/admin/stats
│           ├── settings.js     # GET/PUT /api/admin/settings
│           ├── messages.js     # GET /api/admin/messages
│           └── messages/[id].js # PATCH/DELETE /api/admin/messages/:id
├── lib/                        # 后端共享工具（置于 functions/ 外避免暴露为路由）
│   ├── auth.js                 # Web Crypto HMAC-SHA256 无状态会话鉴权
│   ├── db.js                   # D1 数据访问层
│   ├── http.js                 # JSON 响应与参数解析
│   └── sanitize.js             # XSS 转义、长度校验、屏蔽词检测、UTC 时间格式化
├── schema.sql                  # D1 数据库建表与初始数据脚本（幂等）
├── wrangler.toml               # Wrangler 与 D1 绑定示例配置
├── .dev.vars.example           # 本地 ADMIN_PASSWORD 环境变量模板
└── package.json                # 常用本地调试与 D1 初始化脚本
```

## 快速自定义

- **修改人物与挽联文案**：编辑 [public/config.js](public/config.js)。
- **更换照片**：替换 `public/portrait.jpg`，如人物面部位置偏移，可在 `public/config.js` 的 `portraitFocus` 中调整 `scale`、`offsetX`、`offsetY`。
- **添加背景音乐**：将音频文件保存为 `public/bgm.mp3`；未放置时右上角按钮默认静音且**不会产生 404 控制台报错**。

## 一、创建与初始化 Cloudflare D1 数据库

1. 安装依赖（或直接使用 `npx wrangler`）：
   ```bash
   npm install
   npx wrangler login
   ```
2. 创建 D1 数据库：
   ```bash
   npx wrangler d1 create cyber-memorial-db
   ```
3. 将命令行输出的 `database_id` 填入 `wrangler.toml` 的 `[[d1_databases]]` 配置中。
4. 执行建表与默认数据初始化（本地 / 远端）：
   ```bash
   # 初始化本地模拟 D1
   npm run db:init:local

   # 初始化线上 Cloudflare D1
   npm run db:init:remote
   ```
   也可直接打开 Cloudflare Dashboard → **Storage & Databases** → **D1** → 选择数据库 → **Console**，粘贴 `schema.sql` 内容执行。

## 二、本地调试

1. 复制环境变量模板并设置本地管理密码：
   ```bash
   cp .dev.vars.example .dev.vars
   # 编辑 .dev.vars，修改 ADMIN_PASSWORD=你的密码
   ```
2. 启动 Cloudflare Pages Functions 本地环境：
   ```bash
   npm run dev
   ```
3. 访问地址：
   - 主页面：`http://localhost:8788/`
   - 隐藏管理后台：`http://localhost:8788/admin`

> 若使用 `npx wrangler pages dev public --d1 DB=cyber-memorial-db` 调试，可显式指定本地 D1 绑定名称。

## 三、部署到 Cloudflare Pages

1. 将本目录代码推送到 GitHub / GitLab 仓库（确认 `.dev.vars` 已被 `.gitignore` 忽略）。
2. 登录 **Cloudflare Dashboard** → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** 选择仓库。
3. 构建配置填写：
   - **Framework preset**：`None`
   - **Build command**：留空
   - **Build output directory**：`public`
4. 部署完成后进入该项目 **Settings**，依次配置以下两项：
   - **Bindings**（或 Functions → D1 database bindings）：
     - Variable name：`DB`
     - D1 database：选择刚创建的 `cyber-memorial-db`
   - **Environment variables**：
     - 添加变量 `ADMIN_PASSWORD`（建议类型为 **Encrypt / Secret**），值设为你的管理后台密码。
     - Production 与 Preview 环境按需分别配置。
5. 点击 **Deployments → Retry deployment** 重新触发一次部署，使 D1 绑定与环境变量生效。

> 也可通过 CLI 直接部署：
> ```bash
> npx wrangler pages deploy public --project-name=cyber-memorial
> ```

## 四、管理后台功能（`/admin`）

前台页面不包含任何后台链接，直接访问 `/admin` 并输入 `ADMIN_PASSWORD` 即可进入：

- **香火统计**：查看并手动修改「累计上香 / 白菊 / 电子磕头」数值，支持仅清零上香或一键清零全部统计。
- **留言管理**：按「全部 / 已展示 / 待审核 / 已隐藏」筛选及关键词搜索，支持单条「审核通过」「隐藏 / 驳回」「彻底删除」。
- **审核模式开关**：一键切换「直接发布」或「先审后发」（持久化于 D1 的 `settings` 表）。
- **屏蔽词管理**：动态添加/删除自定义屏蔽词，并可选择命中后的处理策略（「自动拦截」或「转入待审核」）。
