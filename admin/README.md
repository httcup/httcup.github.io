# 书签后台（admin）

`https://xhxh.vip/admin/` —— 给「小胡小胡的书签收藏」用的纯静态管理后台。
不需要服务器：浏览器用 GitHub 令牌通过 Contents API 读写仓库里的 `json/pintree.json`，
点「发布」提交到 `gh-pages` 分支，GitHub Pages 自动重新部署。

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
- **发布**：提交时带上远端文件的 `sha` 做乐观锁，若远端已被别处更新会提示 409 冲突而不会覆盖；提交后约 1–2 分钟 Pages 生效。

## 文件

| 文件 | 说明 |
| --- | --- |
| `index.html` | 页面骨架（含 CSP，只允许连接 `https://api.github.com`） |
| `admin.css` | 样式，沿用前台 `css/xh-home.css` 的 `--xh-*` 设计令牌，支持浅色 / 深色 |
| `admin.js` | 全部逻辑（无依赖、无构建步骤，原生 JS） |

修改 `admin.js` / `admin.css` 后记得把 `index.html` 里的 `?v=` 版本号改一下（GitHub Pages 静态资源缓存 4 小时）。

## 数据格式

```json
[
  {
    "type": "folder",
    "title": "书签栏",
    "children": [
      { "type": "folder", "title": "我的加密书签", "lock": "IA==", "children": [] },
      { "type": "link", "title": "百度", "url": "https://www.baidu.com/" }
    ]
  }
]
```

- 顶层是只含一个根分类的数组；`folder` 有 `children`，`link` 有 `url`。
- `lock` 是密码的 base64（`btoa(密码)`），只是前台访问时的简单校验，**不是真正的加密**，数据内容仍是明文。
- 发布时输出紧凑单行 JSON（`JSON.stringify`），与原文件一致。

## 本地调试

直接用任意静态服务器打开仓库根目录即可（如 `python3 -m http.server`，访问 `/admin/`）。
如需在本地连模拟 API，可在 `admin.js` 加载前定义 `window.__ADMIN_API_BASE__ = 'http://127.0.0.1:8787'`（仅调试用，生产不设置）。
