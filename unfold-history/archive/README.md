# 三维游戏源码归档

《鸿门宴》和《退潮之前》已下架。这里保留原游戏包和[本地入口](entry.js)，供开发与回归测试使用。大厅、GitHub Pages 和离线工坊的默认构建都不包含这两款游戏。

## 在本机打开

在仓库根目录使用 Node.js 22 运行以下命令。

```sh
npm ci
cd unfold-history
npm run build:archive
```

用支持 WebGL 2 的浏览器打开生成的 `benchmark-results/archive.html`，在地址栏的文件名后加上相应参数并回车。

| 游戏包 | 本机文件与参数 | 主要源码 |
| --- | --- | --- |
| [鸿门宴](hongmen/) | `benchmark-results/archive.html?scene=hongmen` | [短篇](../src/story/breach.js)、[四幕故事](../src/story/script.js)、[角色](../src/actors/)、[绘卷](../src/story/panels/README.md)、[字体许可](../src/ui/fonts/README.md) |
| [退潮之前](tide/) | `benchmark-results/archive.html?scene=trials` | [场景交互](../src/trials/escape.js)、[流程状态](../src/trials/escape-state.js)、[海上站](../src/trials/escape-world.js) |

## 回归与性能测试

在 `unfold-history/` 下运行 `npm run benchmark:install` 安装 Chromium，再用 `npm run benchmark:performance` 测量性能，或用 `npm run benchmark` 运行整套评测。结果保存在 `benchmark-results/<run-id>/`。比较不同版本时请使用相同的浏览器和硬件，详见[评测说明](../benchmarks/README.md)。

单独检查海上站逃生流程可运行 `npm run test:trials`。脚本会先构建归档，默认使用本机 Chrome 打开生成的文件。

## 海上站题库与许可

三组关卡各取一道数学题、一道网格题和一道模拟桌面任务，共九题。桌面操作只影响游戏内的模拟环境。

| 来源 | 许可与改编记录 |
| --- | --- |
| [OpenAI GSM8K](https://github.com/openai/grade-school-math) | [MIT，Copyright 2021 OpenAI](../src/trials/data/licenses/GSM8K-LICENSE.txt)。保留原题数值、运算关系与答案，改写为设备配平情境。 |
| [François Chollet 的 ARC-AGI-1](https://github.com/fchollet/ARC-AGI) | [Apache-2.0](../src/trials/data/licenses/ARC-AGI-LICENSE.txt)。保留输入、训练示例和标准输出，改编为信号阵列。 |
| [XLANG NLP Lab 的 OSWorld](https://github.com/xlang-ai/OSWorld) | [Apache-2.0，Copyright 2024 XLANG NLP Lab](../src/trials/data/OSWORLD-SOURCES.md)。保留任务目标和文件名。 |

数学与网格题的固定版本、题目 ID 和校验值见[来源记录](../src/trials/data/SOURCES.json)。在 `unfold-history/` 下运行 `python3 scripts/import-reasoning-levels.py --check` 可校验导入结果。首次运行会下载固定版本的源文件，已有缓存时可加 `--offline`。
