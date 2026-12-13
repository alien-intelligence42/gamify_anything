# 三维故事用字

- 标题用 [Zhi Mang Xing](https://github.com/google/fonts/tree/main/ofl/zhimangxing)，原文件为 `ZhiMangXing-Regular.ttf`。
- 对白用 [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc)，原文件为 `NotoSerifSC[wght].ttf`，字重 525。

这两个 WOFF2 文件由 FontTools 按游戏所用汉字和标点裁剪，未包含的字由本机字体补齐。字体和相应的 SIL OFL 1.1 许可通过 `../fonts.js` 内嵌，无需在运行时联网。

普通构建直接使用仓库内的字体。新增标题、章节或短篇人物名时，在 [subset-fonts.py](../../../scripts/subset-fonts.py) 的 `TITLES` 中补上新字。脚本会从剧情和界面源码提取宋体用字。安装带 WOFF2 支持的 FontTools 后，在 `unfold-history` 目录传入上述两个原始字体文件即可更新。

```sh
python3 scripts/subset-fonts.py ZhiMangXing-Regular.ttf 'NotoSerifSC[wght].ttf'
```
