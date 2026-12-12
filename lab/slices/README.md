# 分区读谱

[打开分区读谱](https://abigalelu.github.io/zlp-focus/lab/slices/) · [查看分支](https://github.com/AbigaleLu/zlp-focus/tree/feature/zlp-slices)

从 FY 倾斜切换到 FX 展宽，保持 5 mm、0.050 eV/ch 与上部 12 行。两例的全高 FWHM 均约 1.155 eV。选区 FWHM 分别约 0.334 eV 和 1.115 eV。拖动选区，比较两侧的镜像谱。

先对模拟探测器的线性强度求和，再对曲线分别归一。总方差按行信号量加权，分解为行内方差均值与各行质心的方差。二者可以加和，半高宽不能这样拆分。行内项包含源宽、相机展宽和采样。计算遵循原版低阶教学模型，不能换算为 GMS 电流。

CSV 的前三个强度列对应选区、全高和对称区。行号从上向下计数，以 1 开始。可将文件拖入[实谱对照](https://abigalelu.github.io/zlp-focus/lab/spectra/)选取强度列。分区与扫描的切换只传递四个模拟残差、光阑和色散。

在仓库根目录直接打开 `lab/slices/index.html`。运行 `node --test lab/shared/*.test.js lab/slices/*.test.js` 检查原版一致性、投影对称性、总强度和方差守恒。
