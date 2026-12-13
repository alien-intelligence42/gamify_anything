# Gamify Anything

用同一个浏览器游戏引擎开发不同题材的互动游戏。各学科分别维护自己的内容、场景规则、美术和发布入口。

| 目录 | 用途 |
| --- | --- |
| [engine/](engine/README.md) | 零运行时依赖的共享引擎 `@gamify/engine`，提供剧情、选择、道具、存档、走位和游戏包工具 |
| [unfold-history/](unfold-history/README.md) | 开卷。游戏大厅收录三款横版角色扮演冒险，创作工坊可将自己的文字改编成游戏 |
| [examples/math/](examples/math/demo.js) | 月面补给站。只用原生 JS、CSS 和共享引擎实现的一道可玩的数学题 |

## 在本机玩

在仓库根目录使用 Node.js 22。运行以下命令后打开[开卷游戏大厅](http://127.0.0.1:4174/)，或直接进入[完璧归赵](http://127.0.0.1:4174/games/wanbi/)和[创作工坊](http://127.0.0.1:4174/studio/)。

```sh
npm ci
npm run preview:pages
```

离线创作时，双击 [开卷.html](unfold-history/开卷.html) 即可进入工坊。输入一段文字，选择「生成游戏」，试玩后可以导出独立的 HTML 游戏。

要体验共享引擎在另一种题材上的用法，在另一个终端运行 `npm run preview:math`，打开[月面补给站](http://127.0.0.1:4175/)。这个例子不需要安装依赖或打包。两款游戏都可以点击目标走近，再点行动确认，也可以用 A、D 和 E。

| 开卷 · 完璧归赵 | 数学示例 · 月面补给站 |
| --- | --- |
| ![蔺相如在秦王和舆图之间寻找国书](unfold-history/previews/wanbi.webp) | ![补给车需要选对算式领取电量](examples/math/preview.webp) |

## 添加内容

- 在**已有题材**里添加新游戏时，沿用该项目的游戏包格式。例如给开卷添加典故，按[游戏包指南](unfold-history/games/README.md)把 `game.json` 放在 `unfold-history/games/<id>/` 即可。
- 要支持**新学科**，可以创建与 `engine/` 平级的 `unfold-math/` 项目。根目录的 npm workspaces 已包含 `unfold-*`。在新项目的 `package.json` 中声明 `"@gamify/engine": "file:../engine"`，从根目录运行 `npm install` 更新锁文件。参考[引擎接口](engine/README.md)和[数学示例](examples/math/)，自行定义规则、内容和画面。

## 测试与发布

```sh
npm run test:engine                  # 只测共享引擎
npm test                             # 运行各工作区测试
npm run build                        # 构建离线创作工坊
npm run build:pages                  # 生成当前发布的游戏站点
node unfold-history/scripts/check-pages.mjs --static
```

[GitHub Actions](.github/workflows/pages.yml) 在 PR 中执行测试、构建和链接检查。合并到 `main` 后发布 `unfold-history/_site/`，包含大厅、`games/<id>/` 下的游戏和 `studio/` 工坊。当前数学示例仅供本机演示。新增工作区不会自动公开，首次启用站点见 [Pages 设置](unfold-history/README.md#使用-github-pages-发布)。
