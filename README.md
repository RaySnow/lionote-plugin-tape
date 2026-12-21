# 胶带

在 Lionote Windows 白板上用胶带盖住 PDF 里的答案。做完一题就点开对应胶带，再点一次盖回。

## 在白板上使用

1. 在笔记右上角「更多」菜单选「PDF标注(插入PDF为背景)」，导入 PDF，再切到「手写/白板」。
2. 已安装签名包时，点击顶部原有画笔与形状工具栏里的「胶带」。在配置页选颜色和纹样，再点「框选遮挡」。确认后回到当前手写白板，用鼠标左键或手写笔分别拖框盖住各题的答案。
3. 在「框选」或「练习」模式，点击已有胶带即可单独揭开，再点原位置盖回。触屏可用手指点按胶带，滑动手指可以浏览画布。
4. 已授权后，在原工具栏选画笔即可直接手写，点「胶带」按钮可回到框选。「练习」模式下也可以在空白处手写。原生胶带工具栏提供「框选」「练习」「移除」「全部盖回」和「退出」。选择「移除」后点要移除的胶带。

胶带坐标保存在本机，按账号、笔记、白板背景和插件隔离。原始 PDF 保持原样，云同步和导出均不包含胶带。重新打开白板时，胶带默认全部盖住。

可以导入双页练习来验收真实白板。分别盖住第一页右栏的多个答案，再用第二页检查翻页后的坐标。[双页数学练习](./examples/math-practice.pdf)

## 安装与试用

需要带有插件 SDK 1.2.0 白板支持的配套 Lionote Windows 构建。当前官网是预热页，SDK 1.2.0 客户端和工具尚未公开下载。

- 在调试版中打开一篇专用测试笔记，进入「手写/白板」。在「设置 → 插件 → 插件市场」点「选择插件包」，导入 ZIP。到「已安装的插件 → 本地试装」，打开胶带的管理菜单，选「在当前白板试用」。在插件面板点「框选遮挡」并确认目标，关闭设置后即可在测试白板拖框。未签名的试装包不会添加正式工具栏入口。重新试用同一篇笔记，按以上步骤再次激活即可看到之前的试装胶带。
- 正式签名包通过插件市场安装。安装后直接在原有画笔与形状工具栏使用「胶带」。

## 构建和预览

项目由 Lionote 独立插件工具的 `init` 创建。以下命令需要 Node.js 22.15 或更新版本和支持 SDK 1.2.0 白板工具的配套 `lionote-plugin.mjs`。将配套工具放在项目根目录，然后在该目录运行。

```powershell
node .\lionote-plugin.mjs dev .
node .\lionote-plugin.mjs pack . .\studio.answer-tape-1.0.0.zip
node .\lionote-plugin.mjs check .\studio.answer-tape-1.0.0.zip
```

打包工具只收录 `manifest.json` 和清单登记的 `index.html`。在客户端和官网开发工具的 `dev` 预览中，插件面板只提供样式与工具选项。双击 `index.html` 会打开独立演示，内含三条可揭盖的胶带，也可以拖框、移除和重置。实际遮挡在 Lionote 的「手写/白板」完成。练习 PDF 的 HTML 源文件可用 Chrome 无页眉页脚打印成 A4 PDF。[练习 HTML 源文件](./examples/math-practice.html)

## SDK 和测试

清单仅登记 `whiteboard.tool` 入口并申请 `whiteboard.activate`。单页等待 `window.lionote.ready`，然后按所选工具呼叫 `window.lionote.call('whiteboard.activate', {mode, color, pattern, label})`。四种模式为 `draw`、`practice`、`erase` 和 `coverAll`。样式参数是六位 HEX 颜色、`solid`、`stripe` 或 `dot` 的纹样及标签「揭晓」。宿主管理白板上的胶带和 PDF。面板离线工作。

```powershell
node .\tests\browser.mjs
```

测试使用本机 Chrome、Edge 或 Chromium。可用环境变量 `CHROMIUM_EXE` 指定浏览器路径。模拟 SDK 验证宿主配置页只挂载样式与工具、四种模式的请求参数、失败重试和 320 像素宽度布局。独立打开 HTML 时另测三条胶带的独立揭盖、逆向拖框、最小拖框限制、删除、重置和全部盖回。

| 控件 | 选择器 |
| --- | --- |
| 框选当前白板 | `.host-action[data-mode="draw"]` |
| 练习、移除和全部盖回 | `.host-action[data-mode="practice"]`、`.host-action[data-mode="erase"]`、`.host-action[data-mode="coverAll"]` |
| 颜色与纹样 | `[data-color]`、`[data-pattern]` |
| 练习工具与纸面 | `[data-demo-mode]`、`#demo-paper` |
| 练习纸胶带与揭开状态 | `[data-tape-id]`、`[data-revealed]` |
| 重置、全部盖回练习纸 | `#demo-reset`、`#demo-cover-all` |
