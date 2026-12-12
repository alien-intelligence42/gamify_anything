# @gamify/engine

共享引擎提供选择、场景、道具、存档和浏览器交互。每个学科创建自己的引擎实例，传入资源名称、场景规则和绘制函数。两个实例可以使用完全不同的角色和道具。

| 导入入口 | 用途 | 运行环境 |
| --- | --- | --- |
| `@gamify/engine` | `createEngine`、`createSceneData`、`follow` | 浏览器或 Node.js |
| `@gamify/engine/browser` | `createStage`、`createReader`、`setupChrome`、`createSaveSlot` | 浏览器 |
| `@gamify/engine/browser/stage.css` | 横版场景、目标、移动和天气样式 | CSS |
| `@gamify/engine/build` | 扫描目录、导出剧情、提供构建选项和本机静态预览 | Node.js |

## 新建学科项目

在仓库根目录创建 `unfold-<学科>/package.json`。以数学为例，最小配置如下。

```json
{
  "name": "unfold-math",
  "private": true,
  "type": "module",
  "dependencies": { "@gamify/engine": "file:../engine" }
}
```

运行一次根目录的 `npm install`，提交更新后的 `package-lock.json`。项目中可以使用包名导入。原生浏览器模块可以直接引用 `engine/index.js`、`engine/browser/index.js` 和 `engine/browser/stage.css`。从仓库根目录运行 `npm run preview:math` 可体验[完整的单题示例](../examples/math/demo.js)。

以下代码演示如何在无 DOM 环境下运行同样的分支逻辑。

```js
import { createEngine } from '@gamify/engine';

const engine = createEngine({ artworks: ['moon'] });
const pack = engine.validatePack({
  type: 'story', art: 'moon', title: '月面补给站',
  description: '给信标充电', role: '补给车', goal: '领到刚好够用的电量',
  nodes: [
    {
      title: '还缺多少电？', text: '三座信标各需四格电，车里已有两格。',
      choices: [
        { label: '领取十格', effect: '电量正好。', to: 1 },
        { label: '领取十四格', effect: '电量超出了需要。', to: 2 }
      ]
    },
    { title: '点亮信标', text: '三座信标都亮了。', choices: [] },
    { title: '再算一次', text: '记得减去已有的两格。', choices: [] }
  ]
});
const game = engine.restore(pack);
engine.choose(game, 0);
console.log(engine.current(game).node.title); // 点亮信标
engine.rewind(game); // 回到起点，保留已解锁的结局
```

手写关卡用 `validatePack(pack)` 校验。所有分支必须向后跳转，每幕最多三个选项，空选项数组表示结局。需要从手写剧情导出游戏包时，调用 `storyPack(story, art, { authored: true })`。工坊自动改编使用默认校验，要求每条路线有 3 至 6 步和全篇至少 3 个结局。

## 给项目接上画面

1. 用 `createSceneData({ places, heroes, weather, characters, props })` 声明项目允许的资源标识。每一项都是字符串数组。校验器会丢弃未声明的字段。
2. 把返回的 `sceneData` 和可选的 `sceneFor(story, index, art)` 传给 `createEngine`。场景由 `place`、`hero`、`weather`、与选项一一对应的 `targets` 以及可选的 `item` 组成。项目可以显式写好每幕场景，也可以按内容推断。拾取 `item` 后，`engine.collect(game, art)` 会解锁 `item.unlock` 指定的选项。
3. 自定义界面时，容器中放置 `.stage` 和 `.controls`，用 `createStage` 挂载场景。传入当前 `node` 和 `scene`，用 `actor(kind)` 返回主角 SVG，用 `drawTarget(target, place)` 返回 `{ sprite, person, large }`。这些 SVG 来自项目代码。用户输入只作为文本处理。行动回调 `pick(i)` 调用 `engine.choose(game, i, art)`，成功后再进入下一幕。换幕前调用 `createStage` 返回的清理函数。
4. 使用内置剧情界面时，调用 `createReader(app, chrome, { engine, actor, drawTarget, brand })`，通过 `reader.open(game, options)` 传入配图、导航和存档回调。可参考[开卷的界面接入](../unfold-history/src/history/player.js)。
5. 用 `createSaveSlot(key, revision)` 读写当前设备的存档。建议把项目名和游戏地址放入 `key`。使用 `engine.restore(story, slot.load(), art)` 续玩，在玩家行动或拾取后调用 `slot.save(game)`。不同版本的剧情会从头开始。

## 构建与验证

`listGames(directory, engine)` 扫描指定的游戏包目录，并使用当前学科的校验规则。`serializeGame(pack, engine)` 将已校验的剧情包序列化为可嵌入 HTML 的 JSON，附带剧情版本号。页头、路由、资源复制和发布范围由宿主项目决定。

在 `engine/` 里执行 `npm test` 可独立运行引擎测试，无需安装任何第三方依赖。仓库根目录的 `npm test` 会运行全部工作区提供的测试。
