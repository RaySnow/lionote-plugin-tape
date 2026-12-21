# 胶带

在 Lionote Windows 白板上用胶带盖住答案。做完一题就点开对应胶带，再点一次盖回。普通白板和 PDF 背景均可使用。

## 在白板上使用

1. 打开可编辑的笔记，切到「手写/白板」。要在 PDF 上练习，从笔记右上角「更多」选择「PDF标注(插入PDF为背景)」后导入文件。可以用项目自带的[双页数学练习](./examples/math-practice.pdf)。
2. 点击顶部画笔与形状工具栏里的胶带图标，用鼠标左键或手写笔像画矩形一样拖框。悬停图标可查看工具提示。
3. 胶带工具已选中时，再点同一个图标会打开设置浮层。可为接下来画的胶带选择颜色和纹样，或使用带提示的图标移除单条、全部盖回和退出工具。
4. 点按已有胶带即可单独揭开或盖回。切换到顶部画笔后可以继续手写，重新选择胶带即可继续框选。触屏手指可以点按胶带，也可以滑动浏览画布。

胶带的位置和样式保存在本机，按账号、笔记、白板背景和插件隔离。重新打开白板时，已有胶带默认全部盖回。原始 PDF 保持原样，云同步和导出均不包含胶带。

## 安装与试用

胶带 `1.1.0` 需要支持插件 SDK `1.3.0` 的 Lionote Windows 构建。市场开放后，正式签名包通过插件市场安装。试装时，在调试版「设置 → 插件 → 插件市场」选择 ZIP。可从「已安装的插件 → 本地试装」进入模拟白板，也可打开专用测试笔记，在顶部白板工具栏试用胶带。此时悬停胶带图标会看到「本地试装」提示。

SDK `1.2.0` 的页面试验包须按 `1.3.0` 契约重新打包。升级沿用 `studio.answer-tape` 插件 ID，对应原来的本机胶带存储。

## 构建和预览

将支持 SDK `1.3.0` 的独立工具 `lionote-plugin.mjs` 放在项目根目录，使用 Node.js 22.15 或更新版本执行。

```powershell
node .\lionote-plugin.mjs dev .
node .\lionote-plugin.mjs pack . .\studio.answer-tape-1.1.0.zip
node .\lionote-plugin.mjs check .\studio.answer-tape-1.1.0.zip
```

在浏览器打开 `dev` 输出的本地地址，可以在模拟白板预览工具。ZIP 根目录仅包含 [manifest.json](./manifest.json)。练习 PDF 留在示例目录，可用 Chrome 将[练习 HTML](./examples/math-practice.html)按 A4 纸型无页眉页脚打印成 PDF。

清单登记唯一的 `whiteboard.tool` 入口，声明 `whiteboard.activate` 权限、离线配置和空的 `views`。`tool` 定义原生图标、提示、默认样式和可选色板与纹样。Lionote 处理实际白板上的输入、渲染和保存。
