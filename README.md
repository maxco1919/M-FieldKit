# 荒野生存手册 · FieldKit 合体安卓版

一个**完全离线**的安卓 App：把 [survival-guide](https://github.com/hehuaqitom/survival-guide) 的 21 个生存手册板块，与 [FieldKit](https://github.com/maxco1919/M-FieldKit) 的定位、罗盘、返程导航、离线轨迹、SOS/照明、后台记录，以及离线植物识别和一组户外工具，合在同一个 WebView 里。

- 仓库：[maxco1919/M-FieldKit](https://github.com/maxco1919/M-FieldKit)
- 安装包：[Releases](https://github.com/maxco1919/M-FieldKit/releases)（GitHub 资产名 `FieldKit-v1.9.apk`；本地文件名为 `荒野生存手册.apk`）
- 当前版本：**1.9**（versionCode 10）
- 包名：`com.survival.fieldkit`
- 最低系统：Android 7.0（API 24），targetSdk 34
- 原生 ABI：`arm64-v8a`、`armeabi-v7a`（ONNX Runtime 1.18.0）
- 签名：本地 debug 签名，仅供个人安装测试，不能上架应用商店

本地构建产物为 [`dist/荒野生存手册.apk`](dist/荒野生存手册.apk)：

```
大小       20,065,405 字节（约 19.14 MiB）
SHA-256    6bf7fe95a612b4a6df5d7661ffd0c09e54cf7bad23cab5cc3bf450462e3c9f86
```

> 内容为通用野外生存常识整理，仅作科普与应急参考，不构成医疗、法律或军事建议。真实险情请优先联系专业救援（中国大陆 110 / 119 / 120）。

---

## 一、功能

### 1. 生存手册（survival-guide）

- **核心管理**：总览、物资储备（30 天过期预警）、农事饲养、团队管理
- **知识储备**：基础百科、医疗常识、野外生存、武器大全、末日预演
- **实用工具**：生存检查清单、生存计算器、高级计算器、单位换算、摩尔斯密码、电子罗盘、30 天健身计划、离线翻译（1.2 万词）、离线专家系统
- **休闲娱乐**：9 个小游戏、自由绘画、解压空间（3D 四季小屋、本地音乐 + 虚拟钢琴、白噪音、呼吸灯、帮我决策）
- **25 份内置速查资料**：元素周期表、物理/数学公式、地质年代表、生命进化史、动物分类、人体九大系统、电路、材料、工程参数、云图识别、文明史时间轴、中国历朝历代、二十四节气、三十六计、世界神话、一千零一夜、可食植物、烹饪技巧、紧急电话、无线电频道、呼号手册、房车改装、天文导航星图、心理健康自评等

### 2. 户外导航（FieldKit）

底部五个标签：**现在 / 罗盘 / 返回 / 知识 / 工具**。

- **现在**：坐标、海拔、精度、速度、日出日落与剩余日照倒计时、气压趋势推测天气、STOP 四步
- **罗盘**：0–360° 刻度、16 方位、锁定目标方位、一键指向起点
- **返回**：返程距离/方位箭头、本机绘制离线轨迹地图、GPX 导出、后台记录；**收藏点 / 航点**紧跟返程导航卡片
- **知识**：44 条野外速查（10 类）
- **工具**：SOS 三短三长三短、照明/爆闪、屏幕与锁屏、水平仪/坡度/测高、太阳能板对齐、金属探测、沸水计时与闪电距离、离线笔记、二维码分享、打包清单、出发前清单、求生计算器、摩斯电码
- **月相与月出月落**：位于「现在」页日照卡片下方，按本机算法近似计算

### 3. 植物识别

- 入口：手册侧边栏「总览」后方的植物识别按钮、总览页统计卡后方的大图标入口、FieldKit 工具页顶部卡片
- 支持「拍照识别」「从相册选择」；原生解码、EXIF 旋转、预处理后，用 ONNX Runtime 1.18.0 在本机推理 **4066 类植物**，返回 top-5
- 结果附带用途与可食性参考、可信度条、易混/近缘属提醒
- 识别结果可保存为**植物发现记录**；记录显示在植物识别页结果下方，可删除、清空，保存时附带时间、坐标和缩略图
- 模型、标签和图片都不出手机；原「离线识物」已统一改名为「植物识别」
- 模型与校准细节见 [`models/plant/README.md`](models/plant/README.md)

### 4. 原生能力与合体

- `TrackService` 前台服务：锁屏继续记轨迹、常驻坐标通知
- `TrackPolicy`：四档自适应采样，纯逻辑单测 24 项
- `MediaStore` 写 GPX；高德 / geo 三级跳转并自动 WGS-84→GCJ-02
- WebView 内原本会静默失败的导出，统一交给 `AndroidBridge.saveFile()` 写入系统「下载」目录
- 备份导入、绘画导入图片、本地 MP3 通过原生文件选择器完成
- `alert()` 由原生 `AlertDialog` 接住
- **零外联**：只放行虚拟域名 `https://appassets.local`，其它 http/https 请求直接 403；应用自身不发起网络请求
- 系统返回键逐级返回：手册板块/子栏目、弹窗、小游戏、解压空间、FieldKit 标签页与 SOS 层都有对应处理

---

## 二、当前界面布局（v1.9）

- 「现在」页：位置 → 日照 → **月相与月出月落** → 气压与天气 → 快速行动 → 迷路提示
- 「返回」页：返程导航 → **收藏点 / 航点** → 地图 → 本段行程 → 原路返回提醒
- 「工具」页：
  1. 植物识别入口
  2. 求救信号
  3. 照明
  4. 屏幕与锁屏
  5. 水平仪 / 坡度 / 测高
  6. 太阳能板对齐
  7. 金属探测
  8. 沸水计时与闪电距离
  9. 离线笔记
  10. 二维码分享
  11. 打包清单
  12. 出发前清单
  13. 求生计算器
  14. 摩斯电码

原独立工具箱页面、侧边栏工具箱入口已移除，工具直接注入 FieldKit 各标签页；体感温度计算和传感器自检界面已移除。

---

## 三、安装与使用

1. 从 [Releases](https://github.com/maxco1919/M-FieldKit/releases) 下载 `FieldKit-v1.9.apk`（即荒野生存手册 v1.9）
2. 允许安装未知来源应用，安装后首次打开授予定位、通知权限
3. 国产 ROM 建议把位置权限设为「始终允许」，并关闭本应用的电池优化
4. 需要较新的 Android System WebView（新代码使用可选链等语法，老系统请先更新 WebView）
5. 换机器/换签名证书后不能覆盖安装，需要先卸载旧版（会清空本地数据）

**离线说明**：应用自身不联网；点击「在手机地图打开」时会交给高德/geo 等外部 App，那一步由外部 App 联网。二维码扫描只读取用户选择的本地图片，不调用摄像头。

---

## 四、构建

环境：**JDK 17 + Android SDK platform 34 + build-tools 34.0.0**。构建脚本按以下顺序查找工具链：

1. 环境变量 `JAVA_HOME` / `ANDROID_SDK_ROOT` / `ANDROID_HOME` / `FIELDKIT_TOOLS`
2. 本工程同级的 `_tools/` 或 `.tools/` 目录
3. 系统 `PATH` 的 `javac`

```bash
# 首次构建需要下载 ONNX Runtime AAR（不随仓库提交）
python tools/fetch_ort_aar.py

# 构建 APK
python build_apk.py
# 或 Linux/macOS：python3 build_apk.py
```

流程：`web/` 同步到 `android/assets/www`，`models/` 同步到 `android/assets/models` → 解出 ORT AAR 的 `classes.jar` 与 arm64-v8a/armeabi-v7a `.so` → `aapt2 compile/link` → `javac` → `d8` → 追加 `classes.dex`、`assets`、`lib/<abi>/*.so` → `zipalign` → `apksigner`。

- 首次构建会用 `keytool` 生成本地调试证书 `android/debug.keystore`（别名 `fieldkit`，口令 `android`）
- 也可以设置 `FIELDKIT_ORT_AAR` 指向已有 AAR；脚本也会查找 `_tools/ort/` 和 `android/libs/`
- 换证书后需要卸载旧版再安装

网页版预览（不需要 Android 工具链）：

```bash
python -m http.server 8321 --bind 127.0.0.1 --directory web
# 浏览器打开 http://127.0.0.1:8321/survival-guide.html 或 /index.html
```

---

## 五、验证

已在本机完成的验证：

| 测试 | 结果 |
|---|---|
| `TrackPolicyTest`（纯 JDK，24 项） | **24 / 24 通过** |
| FieldKit 原版网页端到端测试（CDP + 无头 Edge，44 项） | **44 / 44 通过** |
| 合体层网页端到端测试（CDP + 无头 Edge，38 项） | **38 / 38 通过** |
| 手机布局专项测试（390×844，15 项） | **15 / 15 通过** |
| 手机布局巡检（390 / 360 / 320 宽，21 个板块 + 全部子栏目） | 整页零横向溢出；控制台零错误 |
| 返回键逐级返回专项测试（29 项） | **29 / 29 通过** |
| 内嵌工具与归位布局测试（33 项） | **33 / 33 通过** |
| 植物识别前端、入口、用途与发现记录测试（24 项，fake bridge） | **24 / 24 通过** |
| 上游完整性 + APK 资源一致性校验 | **全部通过** |

复跑方法：

```bash
# 1) 单元测试（路径按实际工具链修改）
_tools/jdk/jdk-17.0.21.1+2/bin/javac -encoding UTF-8 -d _tmp/tpt \
  android/src/com/survival/fieldkit/TrackPolicy.java android/test/TrackPolicyTest.java
_tools/jdk/jdk-17.0.21.1+2/bin/java -Dfile.encoding=UTF-8 -cp _tmp/tpt com.survival.fieldkit.TrackPolicyTest

# 2) 先起本地服务（另一个终端保持运行）
python -m http.server 8321 --bind 127.0.0.1 --directory web

# 3) 浏览器测试（需要 Node 22+，脚本使用全局 WebSocket；Edge 路径按本机修改）
node tests/fieldkit-web-test.mjs
node tests/merge-web-test.mjs
node tests/mobile-layout-test.mjs
node tests/back-navigation-test.mjs
node tests/ai-ui-test.mjs
node tests/extras-test.mjs

# 可选：在其它手机宽度下巡检整页溢出（默认 390×844）
MOBILE_W=360 MOBILE_H=740 node tests/mobile-layout-audit.mjs

# 4) 静态校验
python tests/verify_bundle.py
```

> 浏览器测试脚本里的 Edge 路径写死为 `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`，换机器请改脚本顶部常量。

---

## 六、目录结构

```
fieldkit-handbook/
├─ build_apk.py                 一键构建（不用 Gradle）
├─ dist/荒野生存手册.apk         构建产物
├─ web/
│  ├─ survival-guide.html       原版 + 两行 embed 引用
│  ├─ index.html                FieldKit + 两行 embed 引用
│  ├─ app.js / data.js / styles.css / icon.svg / manifest.webmanifest
│  ├─ ai.html / ai.js           植物识别页面（试用，下方带植物发现记录）
│  ├─ extras.js / extras.css     注入 FieldKit 各标签页的户外工具
│  ├─ lib/qrcode.min.js         二维码生成（qrcode-generator，MIT）
│  ├─ lib/jsQR.min.js           二维码识别（jsQR）
│  ├─ ai-icon.svg               植物识别图标
│  ├─ plant-facts.json          56 条植物用途与可食性参考
│  ├─ plant-lookalikes.json     22 个属的易混/有毒近缘属提醒
│  ├─ plant-info.md             植物资料与开源项目参考来源
│  └─ embed.js / embed.css      合体接线（入口、导出、路由、响应式样式、工具页注入）
├─ models/plant/
│  ├─ model.onnx                QDQ INT8 植物模型（8.16 MB，opset 13）
│  ├─ labels.json               4066 类中文/拉丁标签（约 1 MB）
│  ├─ manifest.json             模型元数据
│  ├─ README.md                 来源、量化与验证记录
│  ├─ calibration/              Commons 图片来源清单与校准报告（图片不入库）
│  └─ LICENSE-quarrying-plant-id.txt
├─ tools/fetch_ort_aar.py       下载构建依赖 onnxruntime-android-1.18.0.aar
├─ android/
│  ├─ AndroidManifest.xml
│  ├─ version.txt               第一行 versionCode，第二行 versionName
│  ├─ res/                      图标、通知图标、主题、文案
│  ├─ libs/README.md            ORT AAR 放置说明（AAR 本身不入库）
│  ├─ src/com/survival/fieldkit/
│  │  ├─ MainActivity.java      原生壳 + 桥
│  │  ├─ AiPlantRunner.java     植物模型加载 / 预处理 / ORT 推理
│  │  ├─ TrackService.java      后台轨迹服务
│  │  └─ TrackPolicy.java       采样策略（纯逻辑）
│  └─ test/TrackPolicyTest.java 24 项单测
└─ tests/
   ├─ fieldkit-web-test.mjs     原 FieldKit 44 项 CDP 测试
   ├─ merge-web-test.mjs        合体层 38 项 CDP 测试
   ├─ mobile-layout-test.mjs    手机布局专项 15 项测试
   ├─ mobile-layout-audit.mjs   21 个板块/全部子栏目布局巡检
   ├─ back-navigation-test.mjs  系统返回键逐级返回 29 项测试
   ├─ ai-ui-test.mjs            植物识别前端、入口、用途与发现记录 24 项测试
   ├─ extras-test.mjs           内嵌工具与归位布局 33 项测试
   ├─ verify_bundle.py          上游完整性 + APK 资源一致性校验
   ├─ source-checksums.json     上游原始文件 SHA-256
   └─ shots-*/                 测试截图（.gitignore 忽略）
```

---

## 七、已知限制与注意事项

1. **调试签名**：只用于本机安装测试；换机器/换证书后需卸载旧版
2. **没有真机/模拟器运行验证**：原生壳的权限提示、WebView 虚拟域名拦截、文件选择器、`MediaStore` 保存、闪光灯、`TrackService` 前台服务、相机/相册、图片方向、APK 实际安装等只做了编译与静态校验。安装后若有白屏或某个原生功能不工作，请先看 `adb logcat -s SurvivalHandbook`（TAG 为 `SurvivalHandbook`）
3. **植物识别不是采食依据**：模型校准只验证了技术链路，数据量小、OOD 拒识弱；置信度、用途/可食性资料都不能作为真实采食或药用依据
4. **近似计算**：月出/月落、太阳位置、金属探测均为离线估算，不能替代专业导航、气象、天文或探测设备；金属探测只用于观察磁场相对变化
5. **二维码**：扫描只读取本地图片，不调用摄像头；二维码内容可能包含敏感位置信息，分享前请确认
6. **WebGL**：3D 四季小屋需要 WebView 支持 WebGL，个别老旧 WebView 可能无法渲染
7. **后台耗电与锁屏行为**：未实测，和 FieldKit 原版一样存在机型差异
8. **上游许可证**：survival-guide 与 FieldKit 仓库目前都没有 LICENSE 文件，本合体版按原样集成用于个人使用；**公开分发前请先确认上游许可或取得作者授权**。Trail-Sense 为 MIT，本仓库未复制其代码，只参考产品思路
9. **内容合规**：手册中包含「武器大全」等板块，属原项目内容；请遵守所在地法律法规，仅作了解/参考

---

## 八、致谢与来源

- survival-guide：<https://github.com/hehuaqitom/survival-guide>（末日生存手册，离线单文件）
- FieldKit：<https://github.com/maxco1919/M-FieldKit>（荒野手册 FieldKit v3.0 模块，纯本机绘制）
- Trail-Sense：<https://github.com/kylecorry31/Trail-Sense>（开源 MIT，户外多工具安卓应用；产品思路参考）
- 植物资料整理参考：[leaf-and-gill](https://github.com/mohamedaminehamdi/leaf-and-gill) 的可信度条与有毒相似种警告思路

本合体工程只新增了原生壳、桥接层、`embed.js`/`embed.css`、植物识别与工具模块，以及构建/测试脚本；两个上游模块的页面内容与逻辑保持原样。
