# 实谱对照

[打开实谱对照](https://abigalelu.github.io/zlp-focus/lab/spectra/) · [查看分支](https://github.com/AbigaleLu/zlp-focus/tree/feature/zlp-spectra)

将调焦前后的单谱分别放入 A 和 B。无需联网解析。文件内容与文件名不会进入链接或写入存储。默认示例为原版混合和无几何像差的模拟谱。

## 输入边界

- 两列能量与强度，支持 CSV、TSV、TXT，也可粘贴。允许一行表头、倒序、科学计数法。无单位按 eV 并提示，meV 和 keV 会统一为 eV。可识别分区读谱导出的三种强度。
- [EMSA/MAS](https://hyperspy.org/rosettasciio/supported_formats/msa.html) 单谱需要能量单位。XY 使用实际 X 列，Y 根据 OFFSET 和 XPERCHAN 构造能轴。
- DM3 / DM4 只读支持处于试验阶段。仅接受唯一的一维实数单谱，能量由 (通道号 − Origin) × Scale 计算。使用从零开始的通道号。无标定数据、复数或谱像应先在采集软件中导出带能轴的单谱。参考 [DM 文件结构](https://www3.ntu.edu.sg/home/cbb/info/dmformat/)与 [ImageJ 格式说明](https://imagej.net/ij/plugins/DM3Format.gj.html)。
- 文本上限 4 MB，DM 上限 16 MB。长度 7–65,536 点。相邻能量间隔相对全轴平均步长的偏差不得超过 0.1%。不自动平滑、拟合、重采样或去卷积。

## 计算与复核

分析窗可跟随各自的原始最高通道、以 0 eV 为中心或覆盖全谱。窗口内任选零基线或连接两端各 5% 样本中位数的直线。FWHM 使用带符号扣底值和最近半高交点线性插值。质心与累计信号分位数只使用非负部分，负信号占比较大时提示。峰顶对齐只影响显示。以峰顶为中心时仍须人工确认最高通道属于 ZLP。

公开检验样本为 Luc Lajaunie 提交的 [EELS DB HF2000 零损峰](https://eelsdb.eu/spectra/zero-loss-c-feg-hitachi-disp-0-214-ev/)，对应 [Lajaunie 等，Ultramicroscopy 149 (2015)](https://doi.org/10.1016/j.ultramic.2014.11.002)。原文件 ol2c.msa 共 1,261 点，色散约 0.214 eV/ch。单独载入，自动半宽 5.8 eV、不扣基线时半高宽约为 1.444 eV，采用两端直线时约为 1.433 eV。这是该样本的复核值，不代表设备规格。未分发原始文件。

在仓库根目录打开 `lab/spectra/index.html`。运行 `node --test lab/shared/*.test.js lab/spectra/*.test.js` 检查解析与读数。DM 的端序和标定使用合成样本测试。公开 [RosettaSciIO 示例](https://github.com/hyperspy/rosettasciio/tree/main/rsciio/tests/data/digitalmicrograph)另用于核对 DM3 能轴、DM4 缺少标定及多维数据的拒绝路径。
