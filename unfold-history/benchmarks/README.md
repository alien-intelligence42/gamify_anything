# 鸿门项目评测

评测直接运行当前游戏源码和构建产物。覆盖机制、真实输入试玩、性能、固定镜头画面；不同维度分别报告，不汇总成一个容易掩盖失败的分数。

## 运行

在 `unfold-history/` 下：

```sh
npm install
npm run benchmark:install                  # 安装当前 Playwright 对应的 Chromium
npm test                                  # 剧情、战斗、碰撞与机制回归
npm run benchmark                         # 构建并运行全部评测
```

也可使用已安装的 Chrome：

```sh
npm run benchmark -- --channel=chrome
```

浏览器版本与 GPU 会写入结果；不同环境的视觉基线不能直接比较。使用 Playwright 自带浏览器时，更新依赖后需要安装匹配版本，见 [Playwright 浏览器说明](https://playwright.dev/docs/browsers)。评测启动独立浏览器上下文和随机端口的本地服务，不接触日常浏览器资料，结束后自动关闭。

分开运行：

```sh
npm run benchmark:logic
npm run benchmark:gameplay -- --channel=chrome
npm run benchmark:performance -- --channel=chrome --repeats=3
npm run benchmark:visual -- --channel=chrome
```

结果保存在命令打印的 `benchmark-results/<run-id>/`：

- `report.html`：本地可打开的总报告、性能图表、证据链接与视觉对照。
- `report.json`：版本、构建 SHA-256、环境、预算、逐项结果。
- `*-actions.json`：实际输入与关键状态观察；失败场景另留截图和 Playwright trace。
- `*.frames.json`：每轮原始帧数据及汇总，便于查卡顿和重复运行差异。
- `visual/`：固定镜头 PNG、元数据、差异图、人工验收表。

可以指定输出目录：`npm run benchmark -- --out=benchmark-results/review --channel=chrome`。输出目录可重复使用，但正式比较建议保留每次默认生成的独立目录。运行报告不会上传。

## 机制与玩法

机制评测运行实际 `Collision`、`Player`、`Input`、`Patrols`、`GateFight` 模块，替换浏览器设备与渲染边界。覆盖：

- 圆心重合、旋转箱体、动态障碍、薄墙视线与低矮物体。
- 键盘与摇杆输入归一化、斜向速度、移动边界。
- 30/60/120Hz 与抖动帧率下的移动、制动和战斗窗口。
- 潜行遮挡、蹲伏、火光暴露与警觉恢复。

浏览器玩法案例使用键盘、鼠标与可信触摸输入，`__game` 仅用于读取观测，不传送玩家、不修改生命值、不强制通关，也不使用 `?auto`：

| 案例 | 验证 |
| --- | --- |
| `gameplay.complete` | 两名守卫倒地、军门开放、入帐、对峙、结尾；张良进入帐中；原故事存档不变 |
| `gameplay.pause-doubleclick` | 双击只启动一个战斗系统；暂停时位置、守卫、生命值和游戏时间冻结；恢复音频 |
| `gameplay.defeat-retry-audio` | 被守卫实际击败；重试恢复生命值、守卫和计数；真实输入解锁音频 |
| `gameplay.save-isolation` | 通过完整故事正常生成存档，再进入与退出短篇；逐字节检查原存档 |
| `gameplay.legacy` | 从完整故事入口跳过对白后获得刘邦控制权并走动，原场景正确恢复 |
| `gameplay.touch` | 移动端扉页按钮可见；真实触摸摇杆移动、盾撞、暂停与恢复 |

移动端案例是桌面 Chromium 的视口和输入模拟，不代表真机 GPU 性能、散热或所有移动浏览器兼容性。音频自动检查验证运行状态和恢复，不判断音色品质。

## 性能

预算集中在 [budgets.json](budgets.json)，供项目讨论调整；它们是目标，不是本次测量后为了全绿而反推的门槛。

- 桌面精细：军门、宴帐各一个场景；p95 帧间隔目标 ≤33.4ms。
- 桌面流畅：军门；p95 目标 ≤25ms。
- 移动布局流畅：390×844 军门；p95 目标 ≤33.4ms。
- 每个配置默认重复两次，每轮预热 1.5 秒、采样 3 秒，汇报最差一轮的 p95。
- 启动时间是新页面导航到游戏就绪，包括初始化与编译；不是清空操作系统和 GPU 缓存后的冷启动。
- 帧间隔包含浏览器调度；`renderSubmitMs` 是主线程提交时间，不冒充 GPU 执行时间。
- draw calls、三角形统计累积整帧所有渲染 pass，避免把最后的全屏后处理四边形误记成整场景只有一次 draw call。

性能场景使用固定视点的实时场景与特效，属于合成负载。实际交互可靠性另由玩法场景验证。避免同时运行其他 GPU 密集任务；比较不同提交时保留同一设备、浏览器、画质、分辨率与供电条件。

超预算默认是 `warn`，保留数值；需要作为发布门槛时使用 `--strict-performance`，会使退出码非零。崩溃、着色器错误和丢失 WebGL 上下文直接失败。

## 画面

画面评测为确定性摆场：固定随机种子、模拟步数、镜头、视口、DPR 和渲染帧。桌面高低画质分别拍军门、樊哙近景与项羽，共六张；另拍一张移动端扉页。它们不作为真实通关证据。

初次执行只有截图和 `needs-baseline`，不会自动把当前版本认定为达标。检查截图后，显式建立或更新对照：

```sh
npm run benchmark:baseline -- --channel=chrome
npm run benchmark:visual -- --channel=chrome --strict-visual
```

基线保存在本机 `benchmarks/baselines/`；报告和基线都默认忽略提交。团队要共享基线时，应先约定统一运行环境并人工检查，再选择归档或追踪这些文件。生成或更新像素基线仅记录当前外观，不等于艺术质量验收。

比较记录浏览器、渲染器、视口、DPR、画质、种子和摆场版本。环境不同标记 `incomparable`，不输出假差异通过。兼容环境下默认容许 0.5% 像素差，颜色差阈值 0.12，忽略抗锯齿像素；超过阈值判失败并输出差异图。阈值见视觉报告，需结合图像人工确认。系统字体版本无法完全识别，系统升级后应额外检查文字差异。参见 [Playwright 视觉比较的环境限制](https://playwright.dev/docs/test-snapshots)。

[visual-review.json](visual-review.json) 保留人物解剖、材质区分、握持与接地、画面可读性、移动布局、真实度与戏剧效果的人工验收项。自动流程不会把待审项改成通过；静态截图不能证明动作没有滑步或穿模。

## 结果与退出码

- `pass`：该自动检查通过。
- `fail`：玩法、机制、运行错误或兼容环境下的画面差异超标；退出码 1。
- `warn`：性能超预算；默认退出码 0，`--strict-performance` 时为 1。
- `review`：未建立、刚更新或不兼容的视觉基线；默认退出码 0，`--strict-visual` 时为 1。

单个场景失败后继续其余评测并输出报告。基础设施启动失败单独记录为 `infrastructure`，不会伪造游戏通过结果。
