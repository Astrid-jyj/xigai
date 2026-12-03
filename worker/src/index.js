const limits = new Map();

function cors(origin, allowed) {
  const accepted = origin === allowed || origin === "http://localhost:5173" || origin === "http://127.0.0.1:5173";
  return {
    "Access-Control-Allow-Origin": accepted ? origin : allowed,
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8",
    "Vary": "Origin",
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers });
}

function rateLimited(ip) {
  const now = Date.now();
  const recent = (limits.get(ip) || []).filter((time) => now - time < 60_000);
  if (recent.length >= 8) return true;
  recent.push(now);
  limits.set(ip, recent);
  return false;
}

function parseModelJson(text) {
  const cleaned = text.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  return JSON.parse(cleaned);
}

async function askModel(env, instructions, input) {
  if (!env.AI) throw new Error("Workers AI binding is not configured");
  const result = await env.AI.run(env.AI_MODEL || "@cf/qwen/qwen3.8-27b", {
    messages: [
      { role: "system", content: instructions },
      { role: "user", content: input },
    ],
    max_completion_tokens: 1600,
    temperature: 0.2,
    reasoning_effort: "low",
    response_format: { type: "json_object" },
    chat_template_kwargs: { enable_thinking: false },
  });
  const text = typeof result === "string"
    ? result
    : result.response || result.choices?.[0]?.message?.content;
  if (!text) throw new Error("模型没有返回文本");
  return parseModelJson(text);
}

async function createQuestions(env, body) {
  const desired = body.difficulty === "light" ? 4 : body.difficulty === "hard" ? 10 : 7;
  const content = String(body.content || "").slice(0, 14_000);
  if (content.length < 20) throw new Error("复习内容太短");
  const previousQuestions = (body.previousQuestions || []).slice(0, 80).map((item) => ({
    hiddenText: String(item.hiddenText || "").slice(0, 100),
    context: String(item.context || "").slice(0, 180),
  }));
  const recurringMistakes = (body.recurringMistakes || []).slice(0, 20).map((item) => ({
    expectedText: String(item.expectedText || "").slice(0, 100),
    wrongCount: Number(item.wrongCount || 0),
  }));
  const data = await askModel(
    env,
    "你是中文复习教练。只输出合法 JSON，不要 Markdown。选择最值得主动回忆的定义、术语、数字、步骤和因果关系。挖空必须是原文中的连续文本，不得改写。避免挖空无意义虚词。优先选择从未考过的知识点；已考题不得重复，除非它在反复错题中。题目之间也不得选择相同答案或相同上下文。",
    `从以下材料生成 ${desired} 道挖空题。返回 {"questions":[{"before":"挖空前上下文","hiddenText":"原文答案","after":"挖空后上下文","reason":"考察原因"}]}。每道题的 before+hiddenText+after 必须能在原文中找到。\n\n已考题标识（默认禁止重复）：${JSON.stringify(previousQuestions)}\n\n反复错题（允许并应适当复习）：${JSON.stringify(recurringMistakes)}\n\n材料：\n${content}`,
  );
  const questions = Array.isArray(data.questions) ? data.questions.slice(0, desired) : [];
  return questions.filter((q) => q.hiddenText && typeof q.before === "string" && typeof q.after === "string");
}

async function createReview(env, body) {
  const payload = JSON.stringify({
    title: String(body.title || "复习材料").slice(0, 100),
    score: body.score,
    results: (body.results || []).slice(0, 12).map((item) => ({
      expected: String(item.hiddenText || "").slice(0, 150),
      answer: String(item.answer || "").slice(0, 150),
      localScore: item.score,
    })),
    recurringMistakes: (body.mistakes || []).slice(0, 12).map((item) => ({
      expected: String(item.expectedText || "").slice(0, 150),
      wrongCount: item.wrongCount,
      lastAnswer: String(item.lastAnswer || "").slice(0, 150),
    })),
  });
  return askModel(
    env,
    "你是严谨、鼓励式的中文复习教练。只输出合法 JSON，不要 Markdown。根据标准答案与学生答案判断当前知识问题，不要夸大，不要虚构材料外事实。",
    `分析本次默写和累计错题。返回 {"summary":"2-3句阶段总结","strengths":["最多3条"],"problems":["最多4条具体问题"],"advice":["最多4条可执行建议"]}。数据：${payload}`,
  );
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = cors(origin, env.ALLOWED_ORIGIN);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, headers);
    if (origin && origin !== env.ALLOWED_ORIGIN && !origin.startsWith("http://localhost:") && !origin.startsWith("http://127.0.0.1:")) {
      return json({ error: "Origin not allowed" }, 403, headers);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (rateLimited(ip)) return json({ error: "请求太频繁，请稍后再试" }, 429, headers);
    try {
      const body = await request.json();
      const url = new URL(request.url);
      if (url.pathname === "/questions") return json({ questions: await createQuestions(env, body) }, 200, headers);
      if (url.pathname === "/review") return json(await createReview(env, body), 200, headers);
      return json({ error: "Not found" }, 404, headers);
    } catch (error) {
      return json({ error: error.message || "AI service failed" }, 500, headers);
    }
  },
};

