import { HttpException, Injectable, Logger } from '@nestjs/common';

const TIMEOUT_MS = 30_000;

interface GeminiReply {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
}

/** Єдине місце, де використовується ключ. Клієнту він не передається. */
@Injectable()
export class GeminiClient {
  private readonly logger = new Logger('Gemini');

  isConfigured() {
    return !!process.env.GEMINI_API_KEY?.trim();
  }

  async ask(system: string, prompt: string): Promise<string> {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) throw new HttpException('AI-порадник ще не налаштовано', 503);
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash';

    let status: number;
    let data: GeminiReply = {};
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 8192 },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      status = res.status;
      if (res.ok) data = (await res.json()) as GeminiReply;
    } catch (e) {
      const name = e instanceof Error ? e.name : 'unknown';
      this.logger.warn(`Запит не вдався: ${name}`);
      throw new HttpException(
        name === 'TimeoutError'
          ? 'AI-порадник не відповів вчасно. Спробуйте ще раз'
          : 'AI-порадник недоступний. Спробуйте пізніше',
        503,
      );
    }
    if (status === 429)
      throw new HttpException(
        'Вичерпано ліміт запитів до AI. Спробуйте пізніше',
        429,
      );
    if (status !== 200) {
      this.logger.warn(`Gemini відповів кодом ${status}`);
      throw new HttpException(
        [400, 401, 403, 404].includes(status)
          ? 'AI-порадник налаштовано неправильно'
          : 'AI-порадник недоступний. Спробуйте пізніше',
        503,
      );
    }

    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!text)
      throw new HttpException(
        'AI-порадник не зміг відповісти. Змініть запитання',
        503,
      );
    return text;
  }
}
