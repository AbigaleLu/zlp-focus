# ZLP Focus

用于理解 GIF 调焦与二维零损峰的交互式教学模拟器。

- [统一分享入口](https://abigalelu.github.io/zlp-focus/)
- [直达像差图谱](https://abigalelu.github.io/zlp-focus/?atlas=zlp&c=0.90)
- [电脑版](https://abigalelu.github.io/zlp-focus/desktop/)
- [手机版](https://abigalelu.github.io/zlp-focus/mobile/)

首页会参考设备与视口自动进入相应版本。点左上角的 ZLP Focus 可切换版本或恢复自动选择，手动偏好保存在当前浏览器。两个直达链接始终打开指定版本。

## 三个工作区

- **自由调焦**　调整八个旋钮，实时比较二维零损峰、等色图和全高积分谱。
- **盲调训练**　选择两项、四项或八项练习，尝试消除隐藏的像差。
- **像差图谱**　对比单项负残差、归零和正残差。切换等色图或二维 ZLP，点击任意小图进入自由调焦。「存图」可导出当前八项对照图。

点「复制图谱链接」分享当前视图与残差幅度。收到链接的朋友会自动进入适合其设备的版本。链接只包含图谱设置，不包含个人调焦或训练进度。

图例由模拟器实时计算。三阶与四阶采用候选模型，实机的极性和步长需要单独标定。

下载完整仓库后可离线打开 `desktop/index.html` 或 `mobile/app.html`。两版共用根目录的 `atlas.js` 和 `atlas.css`。参考文献及图标许可见模拟器。
