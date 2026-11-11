# 开卷 · unfold:history

**一个打开就能玩的历史 3D 网页游戏。** 当前可玩章节为《鸿门宴》，玩家以刘邦的视角进入营帐，观察人物和物件，在四幕剧情中作出选择，走向三种结局。

这一版从头重写，使用 Three.js 在浏览器中实时绘制营帐、人物、材质、灯光、火焰与动画。没有 Unreal、视频模型、视频播放依赖、API 密钥或账号系统。所有模型和纹理由代码构建，当前是**风格化 3D 原型，并非影视级写实人物或史实复原**。

## 打开与分享

直接双击 [`unfold-history/开卷.html`](unfold-history/开卷.html)。约 0.6 MB 的单文件包含全部代码和资源，断网也可运行，不需要安装或登录；需要支持 WebGL 2 的现代浏览器。可以把这个 HTML 发给朋友，让对方下载后用浏览器打开。聊天软件的文件预览通常不支持运行游戏。

要分享一个点击即玩的网址，将 `unfold-history/dist/` 发布到允许匿名访问的静态托管服务即可，入口是 `index.html`。本次尚未重新部署；此前 ChatGPT Sites 工作区不允许互联网公开访问，其旧链接要求登录，不作为公众入口。

本地预览：

```sh
cd unfold-history
npm run dev
```

打开 http://localhost:4173 。已提交构建产物，运行静态预览不需要先安装依赖。

## 玩法

- 鼠标拖动或手指滑动环顾；WASD / 方向键移动；触屏提供方向按钮。
- 点击人物或物件标记，镜头会前往附近，开启交谈或观察；E 可与视野中的近处对象互动。
- 「前往目标」引导至当前剧情人物；「手记」记录发现，也提供探索地点导航。
- 与项伯交谈、察看酒案、观察范增、找到侧门，收集线索并解锁行动。
- 四幕「赴宴 → 暗潮 → 剑影 → 归途」，选择影响杀机和应变，最终得到「脱身归汉」「险渡一夜」「困于鸿门」之一。剑舞、樊哙入帐和撤离镜头实时演出。
- 1 / 2 / 3 选择；J 打开手记；Esc 关闭对话或暂停。设置中可切换流畅画质、减弱镜头运动。声音默认关闭，手动开启后播放程序合成环境音。
- 自动保存每次发现和选择；扉页可继续旅程。存档仅存在当前浏览器，不跨设备同步。存储不可用时仍能完成本次游戏。

历史取材于《史记·项羽本纪》。对白、营帐、时辰和行动细节为文学演绎，非历史考据模型；部分结局是架空推演。当前只实现《鸿门宴》的 3D 体验，尚未实现任意历史文本自动生成 3D 游戏。

## 修改与构建

开发需要 Node.js 和 npm：

```sh
cd unfold-history
npm ci
npm run build:game
npm test
```

`npm run build:standalone` 与 `npm run build:game` 相同：生成 `dist/index.html`、`dist/game.js`、`dist/game.css` 和独立的 `开卷.html`。旧名 `入局.html` 跳转至新入口。

源码：

| 文件 | 用途 |
| --- | --- |
| `game/scene.js` | Three.js 场景、程序模型与纹理、动态火光、人物动画、移动及镜头 |
| `game/main.js` | 交互标记、剧情界面、键鼠触屏操作、存档与环境音 |
| `game/state.js` | 四幕分支、线索解锁、结局计算、存档校验 |
| `game/index.html`、`game/style.css` | 游戏界面与响应式样式 |
| `build-game.mjs` | 本地依赖打包与离线 HTML 生成，无 CDN 请求 |
| `tests/game.test.mjs` | 81 条完整决策路径、三种结局、线索门槛及异常存档 |

使用 Three.js（MIT）和 esbuild（MIT）；运行库许可保留在生成的脚本中。程序化场景没有外部素材下载。

## 保留的早期原型

- `开卷-电影原型.html` / `dist/video.html`：旧版互动电影，包含 19 段代码渲染 MP4。`npm run build:film` 重建电影原型，不覆盖新 3D 入口。
- `开卷-文字版.html` / `dist/text.html`：旧文字版，包含四个历史剧本；`npm run build:text` 重建。
- `render-film.py`、`requirements-render.txt`、`video-production/`：旧视频生成工具，新网页游戏不使用它们。修改旧影片时按 `requirements-render.txt` 安装 Python 依赖，再运行 `python3 render-film.py`。

旧版存储标识保持不变，新 3D 版使用独立的 `unfold-history-3d-v1` 存档，互不覆盖。
