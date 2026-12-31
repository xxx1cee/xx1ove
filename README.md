# 小小手账 · xx1ove

奶油手账风的本地优先恋爱记录应用，支持网页端预览与 Android APK / iOS IPA 打包使用。

## 主要功能

- **手账本**：按事件卡片、随笔便利贴、照片墙记录点滴；支持多本独立手账与单本手账密码加密。
- **专属恋爱日历**：支持跨多天事件横条合并展示、中国常见节假日显示、纪念日/倒数日同色标注与快速跳转。
- **约定与计划**：清单勾选、五星评价、预期复盘、打卡小图、时光信箱，以及一键转为事件手账。
- **本地备份与双人同步**：支持照片无损 ZIP 一键导出/导入，以及基于 Cloudflare Workers + D1 的轻量化双人中转同步（照片签收即焚、伴侣近 3 天动态提醒、点赞与评论）。
- **个性化设置**：浅色/深色双套主题、简体中文 / 繁體中文 / English 三语切换、字体与贴纸风格调节。

## 本地运行网页端

需要安装 **Node.js 18+**。

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器（默认 http://localhost:5173）
npm run dev

# 3. 构建网页静态产物（输出到 dist/）
npm run build
```

> 本地调试如需体验内置演示数据，访问 `http://localhost:5173/?demo=1`；如需双账号同屏联调，访问 `http://localhost:5173/__dual`。

## 打包 Android APK

需要提前安装 **JDK 17+** 与 **Android SDK**（或 Android Studio）。

```bash
# 1. 构建前端产物并同步至 Android 工程
npm run build
npx cap sync android

# 2. 进入 android 目录构建 APK
cd android
./gradlew assembleRelease   # Windows PowerShell 请运行 .\gradlew.bat assembleRelease
```

打包完成后，APK 输出路径为：

```text
android/app/build/outputs/apk/release/app-release.apk
```

也可以直接在本仓库的 **Releases** 页面下载已打包好的 `v1.0.0` 安装包直接安装到安卓手机。

## 技术栈

- React 19 + TypeScript + Vite 6 + Tailwind CSS v4
- Dexie.js（IndexedDB 本地离线存储）+ JSZip + lunar-typescript
- Capacitor 7（Android / iOS 跨端容器）
