import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

async function generateWithFallback(ai: GoogleGenAI, contents: any[]) {
  const models = ['gemini-3.8-flash', 'gemini-3.8-flash-lite'];
  let primaryError: any = null;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({ model, contents });
      } catch (err: any) {
        if (!primaryError) primaryError = err;
        const msg = String(err?.message || '');
        const isRetryable =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('429');
        if (isRetryable) {
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          continue;
        }
        break;
      }
    }
  }

  const rawMsg = String(primaryError?.message || '');
  if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand')) {
    throw new Error('Google AI is experiencing a momentary traffic spike. Please wait 5 seconds and click again.');
  }
  throw primaryError || new Error('AI Tutor could not reach Gemini.');
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is missing in Vercel.' }, { status: 500 });
    }

    const ai = new GoogleGenAI({ apiKey });
    const body = await req.json();
    const {
      questionText,
      options,
      correctAnswer,
      studentAnswer,
      topic,
      mode,
      responseStyle,
      imageBase64,
      imageMimeType,
    } = body;

    const formattingRules = `
FORMATTING RULES (CRITICAL):
- NEVER use LaTeX delimiters such as $ or $$ or \\( or \\).
- Write all mathematical symbols using clean Unicode characters: ×, ÷, −, +, =, ≠, ≤, ≥, √, ², ³, π, θ.
- Write fractions cleanly in plain text like 3/4 or (a + b)/c.
- Keep explanations clear, encouraging, and easy for a Nigerian secondary school student to grasp.`;

    let prompt = '';
    if (mode === 'homework') {
      const sourceContext = imageBase64
        ? 'A student uploaded an image/screenshot of their homework or exam question. Read the question carefully from the image (and any extra note typed below).'
        : 'A student typed a homework question below.';

      prompt =
        responseStyle === 'summary'
          ? `You are a supportive WAEC, NECO, and JAMB tutor for Nigerian secondary school students.\n${formattingRules}\n\n${sourceContext}\nStudent note: ${
              questionText || 'Solve the question shown in the uploaded image.'
            }\n\nGive a concise Summary Response (5–7 lines max):\n1. Final Answer\n2. Core Rule / Formula\n3. Key Steps at a Glance`
          : `You are a supportive WAEC, NECO, and JAMB tutor for Nigerian secondary school students.\n${formattingRules}\n\n${sourceContext}\nStudent note: ${
              questionText || 'Solve the question shown in the uploaded image.'
            }\n\nProvide a Detailed Step-by-Step Response:\n1. Question Summary & Key Concept/Formula\n2. Step-by-Step Working\n3. Final Answer clearly highlighted\n4. Quick WAEC/JAMB Exam Tip`;
    } else {
      const answerHint = correctAnswer
        ? `Official Answer Key: ${correctAnswer}`
        : 'Determine the right option carefully from choices A-D above and state it clearly first.';

      prompt = `You are a supportive WAEC, NECO, and JAMB learning coach.\n${formattingRules}\n\nTopic: ${
        topic || 'General'
      }\nQuestion: ${questionText}\nOptions: ${JSON.stringify(
        options
      )}\n${answerHint}\nStudent Selected: ${
        studentAnswer || 'Not selected yet'
      }\n\nProvide:\n1. Right Answer & Why It Is Correct (state the exact option letter and text, then explain step-by-step).\n2. Why the Other Options Are Incorrect.\n3. Exam Tip for WAEC, NECO, or JAMB.`;
    }

    const contents: any[] = [prompt];
    if (imageBase64) {
      contents.push({
        inlineData: {
          data: imageBase64,
          mimeType: imageMimeType || 'image/jpeg',
        },
      });
    }

    const response = await generateWithFallback(ai, contents);
    return NextResponse.json({ explanation: response.text });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to generate AI tutor explanation.' },
      { status: 500 }
    );
  }
}