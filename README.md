# 开卷 · unfold:history

品牌名：**开卷**，英文名 **unfold**。当前产品 **unfold:history** 专注于历史题材的互动电影。

产品方向：**观看剧情视频 → 做选择 → 播放不同后续 → 不同结局**。项目位于 `unfold-history/`，无需安装运行依赖。

**当前状态：《鸿门宴》已内置 19 段代码生成的动画 MP4，可以完整游玩。** 场景、皮影／剪纸风格人物、关节动作和镜头移动均由本地 Python 程序逐帧绘制，配合成旁白与原创合成环境音，再编码为 1280×720、24 fps、H.264 / AAC 视频。无须模型、API、视频生成服务或账号。其余三个历史剧本的动画尚待制作。

双击 `unfold-history/开卷.html` 打开视频版。《鸿门宴》的全部视频已嵌入独立 HTML，无须登录、网络、本地服务或额外安装。制作工作台可导入 MP4 / WebM 视频；自定义导入素材保存在当前浏览器的 IndexedDB 中，可覆盖对应内置片段。影片制作单可下载为 JSON，包含镜头描述、文件名、分支关系和决策效果。内置视频由代码生成；观看和游玩不需要运行渲染程序。

修改源代码后执行 `cd unfold-history && npm run build:standalone` 重新生成视频版。此前的文字游戏保留在 `unfold-history/开卷-文字版.html`；执行 `npm run build:text` 可重新打包文字版。

公开发布可直接将 `unfold-history/dist/` 部署至支持匿名访问的静态托管平台；游戏不包含账号或登录逻辑。当前 ChatGPT Sites 工作区禁止互联网公开发布，因此原 Sites 链接仍要求登录，不能作为免登录的公众入口。

```sh
cd unfold-history
npm run dev
```

打开 http://localhost:4173 进入视频版；`/text.html` 为此前的文字版。运行 `npm test` 检查剧情路径、视频分支及状态逻辑。

视频版使用原生 HTML video，支持播放、暂停、拖动、音量、全屏、字幕、断点保存和数字键选择。播放结束后才显示选项；选择后播放专属后果片段，再自动进入下一幕。四幕剧本各有 19 个素材位置：4 段主剧情、12 段选择后果、3 段结局。当前视频改编按每个剧本的第一角色视角组织。《鸿门宴》的所有分支均有对应动画。缺失视频会保留进度并停在对应片段，解码失败会给出明确提示。

保留的文字版包含鸿门宴、玄武门之变、甘露之变、白帝城托孤四个剧本，每个剧本提供两个角色、四幕故事、三种结局；选择改变洞察、信任和主动权，洞察可解锁特殊行动。

文字版文本工坊接受 80–10,000 字原文和自定义角色目标，在浏览器内按规则拆成四幕，添加通用决策与结局。**目前没有连接大模型：历史文本的深度理解、专属剧情分支，以及从任意史料自动编排动画尚未实现。当前动画有明确编写的镜头与动作编排。**

`unfold-history/dist/` 是静态资源；`film.js` 负责视频界面与媒体生命周期，`film-engine.js` 负责镜头路由与分支状态，`film-store.js` 负责本地素材保存。`stories.js` 存放内置剧本，`engine.js` 负责局势与结局。`app.js` 为保留的文字版界面。Google Fonts 是可选字体资源，独立 HTML 版本使用系统字体，不发起外部请求。

剧本、存档与最近 100 次结局保存在当前浏览器的 localStorage，不跨设备同步。禁用存储时仍可在当前页面游玩。所有游戏对白和分支结局均为文学演绎，历史参考入口见游戏内说明。

品牌更新后，旧文件入口仍兼容；源码目录已更名为 `unfold-history/`；浏览器存储标识保留原值，以兼容已有进度和视频素材。

## 从代码重新生成视频

已内置的 MP4 可以直接使用。仅修改和重新渲染动画时需要 Python 依赖：

```sh
cd unfold-history
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements-render.txt
python3 render-film.py
npm run build:film
```

`render-film.py` 包含 19 个镜头的动作编排、角色关节绘制、场景、镜头、光影与合成音频。macOS 默认使用系统 `Tingting` 语音生成中文旁白；其他平台默认生成环境音及字幕。`--voice ''` 可禁用旁白。编码器可通过 `FFMPEG_BIN` 指定，默认寻找本地 FFmpeg 或 imageio-ffmpeg 提供的编码器。可用 `UNFOLD_FONT` 指定中文字体文件。

`python3 render-film.py --clip scene-2` 只重绘“剑影入席”；`--manifest-only` 重新生成媒体清单与海报，不重新编码。视频位于 `dist/assets/films/hongmen/`，`dist/film-media.js` 是媒体与字幕清单。`build:film` 将 MP4 和海报嵌入独立 HTML，发布静态目录时则按需加载独立视频文件。
