# 产改知识题库 · 离线刷题 PWA

江西省“天工杯”产业工人队伍建设改革技能竞赛题库（1500 题）的离线刷题 PWA。
纯前端、无后端、无登录、无云数据库；题库随应用打包，做题数据全部保存在本机 IndexedDB，
通过 Safari 添加到 iPhone 主屏幕即可像 App 一样离线使用。

## 题库

- 来源：`题库.docx`（唯一数据源，题目/选项/答案/解析一律保留原文）
- 解析产物：`data/questions.json`（结构化题库，随应用打包）
- 校验报告：`data/parse_report.json`（异常记录与检查明细）

| 题型 | 数量 | 每题分值 |
| --- | --- | --- |
| 单选题 | 860 | 0.6 |
| 多选题 | 240 | 1.0 |
| 判断题 | 400 | 0.5 |
| 合计 | **1500** | — |

模拟考试按 Word 中「理论考核方案」表格组卷：判断 20 题 × 0.5 分 + 单选 100 题 × 0.6 分 +
多选 30 题 × 1 分 = 150 题 / 100 分。考试时长 60 分钟（题库原文未写明时长，按需求方给定规则设定）。

## 技术栈

- React 19 + TypeScript（strict）+ Vite 6
- react-router-dom 7
- Dexie 4（IndexedDB 封装）
- vite-plugin-pwa（Workbox：预缓存全部资源 + SPA 路由回退，完全离线）
- Vitest + jsdom + fake-indexeddb（单元测试 + 应用级冒烟测试）
- Python 3（python-docx）仅用于离线解析题库，不参与运行时

## 目录结构

```
题库.docx                 题库数据源（不改动）
scripts/parse_question_bank.py   题库解析 + 校验脚本（可重复执行）
data/questions.json       解析产物：结构化题库
data/parse_report.json    校验报告（含疑似异常，不修改原文）
public/icons/             PWA 图标
src/
  lib/quiz.ts             判题逻辑（单选/多选/判断，纯函数）
  lib/exam.ts             组卷 / 计分 / 倒计时（纯函数）
  lib/random.ts           可复现随机（洗牌/抽样）
  lib/backup.ts           备份 JSON 严格校验
  db/db.ts                Dexie 数据层（题库与用户数据分离）
  db/seed.ts              题库灌库（首次 fetch，之后全走 IndexedDB）
  pages/                  首页/刷题/错题本/收藏/模拟考试/成绩/统计/设置/分类
tests/                    74 项测试（判题/抽题/计分/持久化/数据完整性/页面冒烟）
```

## 本地运行

```bash
npm install
npm run dev          # http://localhost:5173
```

## 测试与构建

```bash
npm test             # 74 项测试（含 860+240+400=1500 数据完整性、多选严格判题）
npm run typecheck    # TypeScript 严格类型检查
npm run build        # 类型检查 + 生产构建（输出 dist/，含 sw.js 离线预缓存）
npm run preview      # 本地预览生产构建
```

重新解析题库（Word 有更新时）：

```bash
python scripts/parse_question_bank.py          # 解析 + 校验 + 生成 questions.json
python scripts/parse_question_bank.py --check  # 仅对现有 JSON 重新校验
```

## 部署到 GitHub Pages（推荐分发方式）

仓库已内置 `.github/workflows/deploy-pages.yml` 自动部署流水线（推送即自动：测试 → 类型检查 → 构建 → 部署）：

1. 在 GitHub 新建**公开**仓库（如 `qbank-pwa`）；
2. 仓库 Settings → Pages → Source 选 **GitHub Actions**；
3. 本地推送：

```powershell
git remote add origin https://github.com/<你的用户名>/qbank-pwa.git
git push -u origin main
```

4. 等 Actions 中 "Deploy to GitHub Pages" 变绿后，访问
   `https://<你的用户名>.github.io/qbank-pwa/` 即可。
   iPhone Safari 打开 → 分享 → 添加到主屏幕。

以后更新：`git add -A && git commit -m "更新" && git push`，部署全自动；
用户端打开应用会静默更新，刷题数据不受影响。

## iPhone 安装（添加到主屏幕）

1. 把 `dist/` 部署到任意静态服务器（HTTPS 必需），例如本机局域网 `npx vite preview --host`。
2. iPhone Safari 打开应用地址。
3. 点分享按钮 → **添加到主屏幕** → 命名后完成。
4. 从主屏幕图标打开即为全屏独立 App；断网后照常使用。

> 桌面 Chrome/Edge 的「安装应用」同样可用，方便开发调试。

## 数据说明

- 首次打开会把题库灌入 IndexedDB，之后所有页面与答题数据完全本地化，不再依赖网络。
- 做题进度、错题、收藏、考试记录、练习位置均实时持久化，刷新/重启不丢失；模拟考试中途退出自动保存草稿。
- 设置页支持**导出/导入刷题数据 JSON**（导入前严格校验格式）与**清空刷题记录**（题库保留）。

## 题库异常备注（保留原文，未做任何修改）

1. 单选 #117 选项 B 文本为 `%`（原文档中该选项的“10”疑似被 Word 自动编号吞掉，渲染为“36. %”）。
2. 单选 #344 选项 A/B/C 为纯数字文本（字母由 Word 自动编号渲染），属正常排版。
3. 以上内容均以 `题库.docx` 实际内容为准，已在 `data/parse_report.json` 中记录。
