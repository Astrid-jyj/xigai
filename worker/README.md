# 留白 AI Worker

Cloudflare Worker 代理 OpenAI Responses API，避免在 GitHub Pages 前端暴露 API Key。

```powershell
npx wrangler login
npx wrangler secret put OPENAI_API_KEY
npx wrangler deploy
```

部署后把 Worker 地址填写到网页“设置 → AI 服务地址”。
