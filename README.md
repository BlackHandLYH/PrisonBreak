# 逃出生天

一个纯静态 HTML 单人桌游。入口文件是 `index.html`，卡牌图鉴入口是 `cards.html`。

## 本地运行

可以直接打开 `index.html`。如果浏览器拦截本地 ES module，使用本地服务器：

```bash
npm start
```

然后打开终端显示的本地地址。

## GitHub Pages

这个项目不需要构建步骤。发布到 GitHub Pages 时：

1. 将仓库推送到 GitHub。
2. 进入仓库 `Settings -> Pages`。
3. `Source` 选择 `Deploy from a branch`。
4. `Branch` 选择 `main`，目录选择 `/root`。
5. 保存后，GitHub 会生成可访问的网址。

需要发布的文件已经在仓库根目录，`index.html` 会作为网页入口。

