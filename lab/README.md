# ZLP Focus · 功能预览

三个版本各自从原版 bf1ba06 开发，使用相同的低阶教学模型。原版首页和设备分流保留。

| 预览 | 开发分支 | 发布版本 | 方法 |
| --- | --- | --- | --- |
| [分区读谱](https://abigalelu.github.io/zlp-focus/lab/slices/) | [feature/zlp-slices](https://github.com/AbigaleLu/zlp-focus/tree/feature/zlp-slices) | [a8e893f](https://github.com/AbigaleLu/zlp-focus/commit/a8e893f1963fca0caa8d9e32ca478bf5f1bbbb36) | [说明](./slices/README.md) |
| [双轴扫描](https://abigalelu.github.io/zlp-focus/lab/scan/) | [feature/zlp-scan](https://github.com/AbigaleLu/zlp-focus/tree/feature/zlp-scan) | [bdbeca9](https://github.com/AbigaleLu/zlp-focus/commit/bdbeca966d3d6cb602e416047f729644e7ab18a1) | [说明](./scan/README.md) |
| [实谱对照](https://abigalelu.github.io/zlp-focus/lab/spectra/) | [feature/zlp-spectra](https://github.com/AbigaleLu/zlp-focus/tree/feature/zlp-spectra) | [8435272](https://github.com/AbigaleLu/zlp-focus/commit/84352722c98eae8824ef7b8c0dc8be93be41d849) | [说明](./spectra/README.md) |

本仓库从 main 根目录发布 GitHub Pages。这里保存各分支 lab 子目录及共同的 shared 文件，分支上的后续提交需要另行同步。发布时逐项检查共同文件和对应子目录，避免分支相互覆盖。

浏览器直接打开相应子目录下的 index.html 即可，切换到其他功能页的链接指向已发布版本。也可以在仓库根目录执行 `python3 -m http.server 8792 --bind 127.0.0.1`，从 /lab/slices/、/lab/scan/、/lab/spectra/ 进入本地版本。运行 `node --test lab/*/*.test.js` 执行数值与格式测试。页面无外部运行依赖，不连接仪器。
