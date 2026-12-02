# 留白 AI Worker

Cloudflare Worker 通过 Workers AI 调用 Qwen 模型，为 GitHub Pages 提供智能出题和复习分析。

```powershell
npx wrangler login
npx wrangler deploy
```

部署后把 Worker 地址填写到网页“设置 → AI 服务地址”。不需要第三方模型 API Key。
