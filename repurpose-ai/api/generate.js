export default async function handler(req, res) {
  // Handle CORS preflight
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server missing GEMINI_API_KEY environment variable.' });
  }

  const {
    title,
    content,
    tone,
    audience,
    format,
    model: requestedModel,
    prompt: rawPrompt
  } = req.body || {};

  if (!rawPrompt && !content) {
    return res.status(400).json({ error: 'Content or prompt is required.' });
  }

  const formatInstructions = {
    linkedin: 'Write a high-converting LinkedIn post with a strong hook, short scannable paragraphs, clear takeaways, and a subtle engagement question at the end. No markdown headers.',
    x_thread: 'Write an engaging X (Twitter) thread of 5 to 7 numbered tweets (1/..., 2/..., etc.). Keep each tweet concise and punchy under 280 characters.',
    newsletter: 'Write a crisp, high-value newsletter blurb with a compelling subject line, 2–3 tight paragraphs, and a clear takeaway.',
    video_script: 'Write a 45–60 second short-form video script (Reels/TikTok/Shorts) formatted with [HOOK], [BODY], and [CTA] cues.'
  };

  const finalPrompt = rawPrompt || `You are an expert content repurposing strategist.

Transform the following long-form content into a ${format || 'social media post'}.

Format Instructions:
${formatInstructions[format] || 'Write a compelling, ready-to-publish social media post.'}

Topic / Title: ${title || 'Not specified'}
Voice & Tone: ${tone || 'Professional & Insightful'}
Target Audience: ${audience || 'General audience'}

Source Content:
${content}

Output ONLY the final ready-to-publish text. Do not include introductory chatter.`;

  // Allow only approved models; try selected model first, then auto-fallback on 503/429
  const ALLOWED_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
  const primaryModel = ALLOWED_MODELS.includes(requestedModel)
    ? requestedModel
    : 'gemini-3.8-flash';
  const MODELS = [primaryModel, ...ALLOWED_MODELS.filter((m) => m !== primaryModel)];

  let lastError = 'All models are currently experiencing high demand. Please try again.';
  let generatedText = null;

  for (const model of MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: finalPrompt }] }],
            generationConfig: {
              temperature: 0.7
            }
          })
        }
      );

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        break;
      }

      lastError = data.error?.message || `API error (${response.status})`;

      // Fall back to the next model only on temporary overload or rate limits
      if (response.status !== 503 && response.status !== 429) {
        break;
      }
    } catch (err) {
      lastError = err.message || 'Network error calling Gemini API.';
    }
  }

  if (generatedText === null) {
    return res.status(503).json({ error: lastError });
  }

  return res.status(200).json({ result: generatedText });
}
