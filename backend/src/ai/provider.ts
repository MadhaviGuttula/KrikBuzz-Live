/**
 * AI provider abstraction.
 * Supports Gemini, OpenRouter, or fallback template commentary.
 * API keys are read from environment variables — never from frontend code.
 */

export interface AIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AIResponse {
  text: string;
  model: string;
}

// ─── Gemini ──────────────────────────────────────────────────────────────────

async function callGemini(prompt: string): Promise<AIResponse> {
  const apiKey = process.env.GEMINI_API_KEY!;
  const model = 'gemini-1.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 150, temperature: 0.8 },
    }),
  });

  if (!res.ok) throw new Error(`Gemini API error: ${res.status} ${await res.text()}`);
  const json = await res.json() as any;
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return { text: text.trim(), model };
}

// ─── OpenRouter ───────────────────────────────────────────────────────────────

async function callOpenRouter(messages: AIMessage[]): Promise<AIResponse> {
  const apiKey = process.env.OPENROUTER_API_KEY!;
  const model = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://krikbuzz.live',
      'X-Title': 'KrikBuzz Live',
    },
    body: JSON.stringify({ model, messages, max_tokens: 150 }),
  });

  if (!res.ok) throw new Error(`OpenRouter error: ${res.status} ${await res.text()}`);
  const json = await res.json() as any;
  const text = json.choices?.[0]?.message?.content || '';
  return { text: text.trim(), model };
}

// ─── Fallback template commentary ────────────────────────────────────────────

function templateCommentary(ballData: BallContext): string {
  if (ballData.isWicket) {
    const templates = [
      `${ballData.batsmanName} is dismissed! ${ballData.wicketType ? `Out ${ballData.wicketType}!` : ''} The fielding side erupts!`,
      `Big wicket! ${ballData.batsmanName} has to walk back to the pavilion.`,
      `That's the end of ${ballData.batsmanName}. ${ballData.wicketType || 'Dismissed'}!`,
    ];
    return templates[Math.floor(Math.random() * templates.length)];
  }
  if (ballData.runs === 6) {
    const templates = [
      `Massive SIX! ${ballData.batsmanName} sends that into the stands!`,
      `That's out of the ground! Six more runs for ${ballData.batsmanName}!`,
      `Maximum! ${ballData.batsmanName} clears the boundary with ease!`,
    ];
    return templates[Math.floor(Math.random() * templates.length)];
  }
  if (ballData.runs === 4) {
    const templates = [
      `FOUR! ${ballData.batsmanName} finds the gap and races to the boundary.`,
      `Superb shot from ${ballData.batsmanName} — four runs!`,
      `That's bisected the field! Four runs!`,
    ];
    return templates[Math.floor(Math.random() * templates.length)];
  }
  if (ballData.extraType === 'wide') {
    return `Wide delivery from ${ballData.bowlerName}. An extra run for the batting side.`;
  }
  if (ballData.extraType === 'noball') {
    return `No-ball! Free hit coming up. An expensive delivery from ${ballData.bowlerName}.`;
  }
  if (ballData.runs === 0) {
    const templates = [
      `Dot ball. ${ballData.bowlerName} keeps it tight.`,
      `Good length delivery — no run. Well bowled by ${ballData.bowlerName}.`,
      `Defended back to the bowler. Dot ball.`,
    ];
    return templates[Math.floor(Math.random() * templates.length)];
  }
  if (ballData.runs === 1) {
    return `${ballData.batsmanName} works it for a single, rotating the strike.`;
  }
  if (ballData.runs === 2) {
    return `Good running between the wickets — two runs!`;
  }
  if (ballData.runs === 3) {
    return `Excellent running! Three runs taken.`;
  }
  return `${ballData.runs} run${ballData.runs !== 1 ? 's' : ''} scored.`;
}

// ─── Moderation ──────────────────────────────────────────────────────────────

const BLOCKED_PATTERNS = [
  /\b(fuck|shit|ass|bitch|bastard|cunt|dick|cock|pussy|whore|slut)\b/i,
  /\b(hate|kill|die|murder|terrorist|bomb)\b/i,
  /\b(nigger|faggot|retard|spastic)\b/i,
];

export function localModerationCheck(text: string): { blocked: boolean; reason?: string } {
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(text)) {
      return { blocked: true, reason: 'Message contains prohibited content.' };
    }
  }
  return { blocked: false };
}

async function aiModerationCheck(text: string): Promise<{ blocked: boolean; reason?: string }> {
  const prompt = `You are a content moderation system for a cricket fan chat. 
Respond with ONLY valid JSON: {"blocked": true/false, "reason": "optional reason if blocked"}.
Is the following message abusive, hateful, or inappropriate for a family sports chat?
Message: "${text.replace(/"/g, '\\"')}"`;

  try {
    const response = await generateText(prompt);
    const json = JSON.parse(response.text.replace(/```json|```/g, '').trim()) as { blocked: boolean; reason?: string };
    return json;
  } catch {
    // Fall back to local check on AI failure
    return localModerationCheck(text);
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface BallContext {
  runs: number;
  extras: number;
  extraType: string | null;
  isWicket: boolean;
  wicketType?: string;
  batsmanName: string;
  bowlerName: string;
  totalScore: number;
  wickets: number;
  overs: string;
  matchTitle: string;
}

/**
 * Generate one line of commentary for a delivery.
 * Never blocks — returns fallback if AI is unavailable.
 */
export async function generateCommentary(ball: BallContext): Promise<string> {
  const hasGemini = !!process.env.GEMINI_API_KEY;
  const hasOpenRouter = !!process.env.OPENROUTER_API_KEY;

  if (!hasGemini && !hasOpenRouter) {
    return templateCommentary(ball);
  }

  const prompt = `You are a cricket commentator for ${ball.matchTitle}.
Generate ONE punchy commentary sentence (max 15 words) for this delivery:
- Batsman: ${ball.batsmanName}
- Bowler: ${ball.bowlerName}  
- Runs: ${ball.runs}${ball.extraType ? ` (${ball.extraType})` : ''}
- Wicket: ${ball.isWicket ? `YES - ${ball.wicketType}` : 'No'}
- Score: ${ball.totalScore}/${ball.wickets} in ${ball.overs} overs

Reply with ONLY the commentary sentence. No quotation marks. No extra explanation.`;

  try {
    const result = hasGemini ? await callGemini(prompt) : await callOpenRouter([{ role: 'user', content: prompt }]);
    return result.text || templateCommentary(ball);
  } catch (err) {
    console.error('[ai] commentary generation failed:', err);
    return templateCommentary(ball);
  }
}

/**
 * Generate text with the available AI provider.
 */
export async function generateText(prompt: string): Promise<AIResponse> {
  const hasGemini = !!process.env.GEMINI_API_KEY;
  const hasOpenRouter = !!process.env.OPENROUTER_API_KEY;

  if (hasGemini) return callGemini(prompt);
  if (hasOpenRouter) return callOpenRouter([{ role: 'user', content: prompt }]);

  return { text: 'AI provider not configured.', model: 'none' };
}

/**
 * Moderate a chat message.
 */
export async function moderateMessage(text: string): Promise<{ blocked: boolean; reason?: string }> {
  // Always run local check first (fast, no API call)
  const local = localModerationCheck(text);
  if (local.blocked) return local;

  // Only call AI moderation if a provider is configured
  const hasAI = !!process.env.GEMINI_API_KEY || !!process.env.OPENROUTER_API_KEY;
  if (hasAI) {
    return aiModerationCheck(text);
  }
  return { blocked: false };
}
