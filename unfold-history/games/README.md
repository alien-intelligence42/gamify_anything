# 把自己的游戏放进大厅

在 `unfold-history` 目录运行 `npm ci`。每款游戏使用一个目录，目录名就是网址的一部分。使用 1 到 64 个小写英文字母、数字和单连字符，例如 `spring-letter`。连字符须在两个字母或数字之间。保留原目录名能让玩家的旧链接继续生效。

## 从文字、模板或工坊开始

以下命令任选一条。已有同名目录时，命令会停止并保留原有文件。

```sh
npm run game:new -- spring-letter
npm run game:new -- spring-letter ./我的故事.txt
npm run game:new -- spring-letter ./game.json
```

- 省略文件时会复制[《春分来信》模板](../templates/story/game.json)。替换标题、角色、场景和选项即可。
- 使用 UTF-8 文本时，生成器会在本地改编。可以先写一行标题，再写一行「角色：山驿信使」，其余行放正文。生成后可以手工调整分支。
- 使用浏览器时，进入「创作工坊」，输入原文并点「生成游戏」，试玩后点「导出」→「JSON 游戏包」。可以使用第三条命令，也可以直接把文件放到 `games/spring-letter/game.json`。

运行 `npm run preview:pages`，访问[新游戏](http://localhost:4174/games/spring-letter/)或[游戏大厅](http://localhost:4174/)。预览服务启动时会构建一次。改动后在另一终端执行 `npm run build:pages` 再刷新。提交新目录并向 `main` 发起 PR 即可加入发布流程。无需注册路由，也无需提交 `_site/`。

## 一幕、两种结局的完整游戏

```json
{
  "type": "story",
  "title": "最后一班船",
  "description": "潮水将至，船上只余一个位置。",
  "art": "sea",
  "order": 40,
  "role": "送信人",
  "goal": "在天亮前让对岸收到潮汛警报",
  "nodes": [
    {
      "title": "渡口",
      "text": "船夫催你上船。提灯的老妇追来，怀里抱着给女儿的药。",
      "choices": [
        { "label": "登船，亲自送信", "effect": "你把药包也接了过来。", "to": 1 },
        { "label": "让出座位，托她送信", "effect": "她把信小心地缝进衣襟。", "to": 2 }
      ]
    },
    { "title": "两件差事", "text": "你在钟楼敲响警钟。天亮时，药包也到了姑娘手上。", "choices": [] },
    { "title": "隔岸灯火", "text": "对岸次第亮起灯火。你守在渡口，接应赶来的乡亲。", "choices": [] }
  ]
}
```

| 字段 | 写法 |
| --- | --- |
| `title`、`description` | 大厅名称和简介，最多 24、100 字 |
| `art` | `palace` 宫殿、`valley` 桃谷、`sea` 灯塔 |
| `order` | 可选整数，默认 100。分组内按数值从小到大排列，同值按目录名排列 |
| `role`、`goal` | 玩家身份和目标，最多 20、80 字 |
| `nodes` | 2 到 1000 个场景，从下标 0 开始。每幕标题最多 24 字，正文最多 360 字 |
| `choices` | 一幕最多三个选项。空数组代表结局，一个选项可用于过场 |
| `label`、`effect`、`to` | 选项文本最多 50 字，进入下一幕时显示的后果最多 120 字，目标为场景下标 |

文本长度按 UTF-16 代码单元计。每个选项必须指向当前场景之后的有效下标。同一场景的选项文字和去向各自唯一。不同路线可以汇合，所有场景都要能从开头抵达。构建会校验这些规则。手写游戏可自由安排长度，工坊自动改编的剧本每条路线有 3 到 6 次选择。

发布页只打包剧情、插画标识和剧情版本。存档按游戏网址保存在当前浏览器。修改剧本、角色、游戏标题或目标会让新版本从头开始。只改大厅简介、排序或配图会保留进度。

## 复用代码或接入自己的玩法

- [剧情校验与路径回放](../src/core/story.js)和[游戏状态](../src/core/game.js)没有 DOM 依赖。用 `restore(validatePack(pack), progress)` 创建文字游戏，`current(game)` 读取当前幕和足迹，`choose(game, 0)` 选择第一个选项，`rewind(game, 0)` 回到开头。存档只需保留 `path` 和 `found`。切换版本时可参考[独立页面](../src/pages/play.js)。
- [阅读界面](../src/core/reader.js)接受宿主传入的导航、存档回调和配图。独立网页、工坊和离线文件共用同一套选择与回退逻辑。
- 自定义玩法可参考[退潮之前](tide/index.js)。在 `game.json` 里填 `type: "custom"`、`title`、`description`、`art` 和可选的 `order`，同目录放 `index.js`。构建时 esbuild 会独立打包这个入口。可用 `document.querySelector('#app').replaceChildren()` 清空默认载入界面，挂载自己的内容，从 `../../` 返回大厅。使用相对链接，图片和样式通过 [esbuild 已配置的导入类型](../scripts/browser.mjs) 引入。其他文件不会自动复制。
- [工坊示例](../src/ink/examples.js)固定引用 `wanbi`、`taoyuan` 和 `fog-letter` 三份剧本及其 `source` 原文。新增游戏无需修改示例。更换内置示例时一并检查工坊适配逻辑和测试。自定义入口与工坊同源，请只提交可信代码。剧本、示例原文和打包资源都会被玩家读到，请勿包含密钥或私人材料。

## 发布前自测

```sh
npm test
npm run build:pages
node scripts/check-pages.mjs --static
npm run benchmark:install
npm run test:pages
node scripts/check-pages.mjs --legacy
```

前三条对应 PR 的内容检查。后面三条安装 Chromium 并检验仓库子路径、手机和电脑页面、刷新续玩、导出和两款三维游戏入口。发布设置见[仓库首页](../../README.md)。
