# xigai / 留白 · 主动回忆复习

一个可公开访问的主动回忆复习网站。支持 TXT、Markdown、PDF 和 DOCX 导入；每份材料有独立档案、随机挖空、在线默写、批改、阶段性问题总结和重点错题本。

数据默认保存在访问者自己的浏览器 `localStorage` 中，不需要账号或后端数据库。

## 本地运行

在 `study-web` 目录启动任意静态服务器，例如：

```powershell
python -m http.server 5173
```

然后打开 `http://localhost:5173`。

## GitHub Pages

项目包含 `.github/workflows/pages.yml`。推送到 `main` 后，GitHub Actions 会自动发布静态网站。

PDF 和 Word 解析库从 CDN 按需加载；TXT/Markdown、挖空、批改、错题本和档案管理不依赖外部服务。
