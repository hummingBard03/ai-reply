// Vercel Serverless Function: Anthropic API へのプロキシ。
// APIキーはサーバー側の環境変数 ANTHROPIC_API_KEY にだけ置き、
// ブラウザには絶対に渡さない（VITE_ 付き変数はバンドルに埋め込まれて丸見えになるため）。
// フロントからは /api/messages に POST するだけ。

// 10人分のリプライ生成は10秒以上かかることがあるため、関数の実行時間上限を
// Hobbyプランで設定できる最大の60秒まで伸ばす（デフォルト10秒だとタイムアウトする）。
export const maxDuration = 60

type AnthropicMessage = {
  role: 'user' | 'assistant'
  content: string | Array<Record<string, unknown>>
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST only' })
  }

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set on the server' })
  }

  const { model, max_tokens, system, messages } = req.body ?? {}
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages is required' })
  }
  // 使いすぎ防止の上限（このアプリの最大は 2048）
  const cappedTokens = Math.min(Number(max_tokens) || 1024, 4096)

  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: model || 'claude-sonnet-4-6',
        max_tokens: cappedTokens,
        ...(system ? { system } : {}),
        messages: messages as AnthropicMessage[],
      }),
    })

    const data = await upstream.json()
    return res.status(upstream.status).json(data)
  } catch (e) {
    return res.status(502).json({ error: 'Upstream request failed' })
  }
}
