// api/generate.js
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { content, tone, audience, format, title } = req.body;

  if (!content || !format) {
    return res.status(400).json({ error: 'Content and format are required.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server missing GEMINI_API_KEY.' });
  }

  const formatPrompts = {
    linkedin: 'Write an engaging LinkedIn post with a strong hook, short scannable paragraphs, bullet points, and a call-to-action question at the end.',
    x_thread: 'Write a viral X (Twitter) thread of 5-7 numbered tweets. Each tweet must be under 280 characters. Tweet 1 must be a scroll-stopping hook.',
    newsletter: 'Write a concise, value-packed newsletter section with a catchy subject line, brief intro, 3 key takeaways, and a closing line.',
    video_script: 'Write a 60-second short-form video script (Reels/TikTok/Shorts) formatted with [HOOK], [BODY], and [CTA] sections plus brief visual cues.'
  };

  const prompt = `
You are an expert content strategist and ghostwriter.
Transform the following source content into a ${format} piece.

Instructions:
${formatPrompts[format] || 'Repurpose this content clearly and engagingly.'}
- Tone: ${tone || 'Professional & insightful'}
- Target Audience: ${audience || 'Founders, creators, and professionals'}
${title ? `- Title/Topic: ${title}` : ''}

Source Content:
"""
${content}
"""
Return ONLY the finished content with no introductory meta-commentary.
  `.trim();

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7 }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'Gemini API error' });
    }

    const generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return res.status(200).json({ result: generatedText });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error', details: err.message });
  }
}