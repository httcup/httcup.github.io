# 书签后台（admin）

`https://xhxh.vip/admin/` —— 给「小胡小胡的书签收藏」用的纯静态管理后台。
不需要服务器：浏览器用 GitHub 令牌通过 GitHub API 读取仓库里的 `json/pintree.json`（书签数据）和 `json/engines.json`（搜索引擎配置），
点「发布」后用 Git Data API 把改动合并成 **一个提交** 推到 `gh-pages` 分支，GitHub Pages 自动重新部署。

## 使用

1. 打开 <https://xhxh.vip/admin/>。
2. 粘贴一个 GitHub **Fine-grained personal access token**：
   - 新建地址：<https://github.com/settings/personal-access-tokens/new>
   - Repository access：Only select repositories → 只选 `httcup/httcup.github.io`
   - Permissions → Repository permissions → **Contents: Read and write**（Metadata 会自动变成 Read-only）
3. 点「连接 GitHub」。令牌默认只保存在当前浏览器（勾选「记住令牌」存 localStorage，不勾选存 sessionStorage），随时可在「设置 → 退出登录」清除。

## 能做什么

- **分类**：新建、重命名、移动到其他分类、删除（可撤销）、加密 / 修改密码 / 解除加密（`lock = btoa(密码)`，与前台校验方式一致）。
- **书签**：新增、编辑（双击书签也行）、移动到其他分类、删除；拖动左侧手柄调整顺序（书签和子分类都支持）。
- **批量**：批量添加（每行一条：`标题 网址`、`标题 | 网址` 或只写网址，自动跳过重复）；勾选多条后批量移动 / 删除。
- **搜索**：顶部搜索框搜全部书签和分类（⌘K / Ctrl+K 聚焦），可直接编辑或定位到所在分类；侧栏可按名称筛选分类。
- **撤销 / 重做**：最多 40 步（⌘Z / ⇧⌘Z），「设置 → 恢复已发布版本」可整体放弃未发布改动。
- **本地草稿**：未发布的改动会自动存一份在 localStorage，刷新或误关页面后提示恢复。
- **导入 / 导出**：导出的 JSON 与 `json/pintree.json` 格式完全一致；导入只替换编辑区，发布后才生效。
- **搜索引擎**（侧栏顶部「搜索引擎」入口）：管理首页搜索框下方那一排引擎——新增、修改（名称 / 搜索地址 / 是否复制关键词）、拖拽或上下箭头排序、开关控制显示 / 隐藏、删除；「本站」是内置本地搜索模式，固定在第一位，不可删除 / 隐藏，只可改名。改动与书签数据一起发布，只产生一个提交。
- **发布**：发布前先校验远端文件 `sha` 没有变化，再用 Git Data API 生成新 tree / commit 并以非强制方式更新分支；若远端已被别处更新会提示 409 冲突而不会覆盖；提交后约 1–2 分钟 Pages 生效。
- **下载书签导出插件**：侧栏底部按钮直接下载 `download/pintree-exporter.zip`（Chrome 扩展，源码在 `httcup/pintree-exporter`）。装好后在扩展里勾选书签文件夹、重命名或加锁，导出 `pintree.json`，再用后台「导入」或直接覆盖仓库文件。

## 文件

| 文件 | 说明 |
| --- | --- |
| `index.html` | 页面骨架（含 CSP，只允许连接 `https://api.github.com`） |
| `admin.css` | 样式，沿用前台 `css/xh-home.css` 的 `--xh-*` 设计令牌，支持浅色 / 深色 |
| `admin.js` | 全部逻辑（无依赖、无构建步骤，原生 JS） |

修改 `admin.js` / `admin.css` 后记得把 `index.html` 里的 `?v=` 版本号改一下（GitHub Pages 静态资源缓存 4 小时）。

## 数据格式

### `json/pintree.json`（书签数据）

```json
[
  {
    "type": "folder",
    "title": "书签栏",
    "children": [
      { "type": "folder", "title": "我的加密书签", "lock": "IA==", "children": [] },
      { "type": "link", "title": "百度", "url": "https://www.baidu.com/", "desc": "全球最大的中文搜索引擎，支持网页、图片、知道等搜索。" }
    ]
  }
]
```

- 顶层是只含一个根分类的数组；`folder` 有 `children`，`link` 有 `url`。
- `link` 可选 `desc`（网站介绍）：前台卡片标题下方会显示这段文字（最多两行），留空则照旧显示网址；兼容旧字段名 `description`。可点书签编辑弹窗里的「网站介绍（选填）」修改。
- `lock` 是密码的 base64（`btoa(密码)`），只是前台访问时的简单校验，**不是真正的加密**，数据内容仍是明文。
- 发布时输出紧凑单行 JSON（`JSON.stringify`），与原文件一致。

### `json/engines.json`（搜索引擎配置）

```json
[
  { "name": "本站", "value": "local" },
  { "name": "DeepSeek", "value": "https://chat.deepseek.com/?q=", "copy": true },
  { "name": "百度", "value": "https://www.baidu.com/s?wd=" },
  { "name": "某引擎", "value": "https://example.com/search?q=", "hidden": true }
]
```

- 数组顺序即前台显示顺序；`value` 为 `"local"` 的「本站」是内置本地搜索模式（固定在第一位，前台会自动保证它存在且排第一）。
- `copy: true`：提交搜索时先把关键词复制到剪贴板，再打开搜索地址（适合不认 URL 参数的 AI 站点）。
- `hidden: true`：前台不渲染该引擎；后台仍会显示（带「已隐藏」标记），可随时打开。
- 搜索地址：关键词会做 URL 编码后直接拼在 `value` 末尾；前台 `index.html` 里写死的 17 个按钮是读取失败时的兜底。
- 发布时输出 2 空格缩进的 JSON（末尾带换行），方便在 GitHub 上看 diff。

## 本地调试

直接用任意静态服务器打开仓库根目录即可（如 `python3 -m http.server`，访问 `/admin/`）。
如需在本地连模拟 API，可在 `admin.js` 加载前定义 `window.__ADMIN_API_BASE__ = 'http://127.0.0.1:8787'`（仅调试用，生产不设置）。
