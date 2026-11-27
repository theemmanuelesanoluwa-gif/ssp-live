import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

async function generateWithRetry(ai: GoogleGenAI, contents: any[], retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents,
      });
    } catch (err: any) {
      const msg = String(err?.message || '');
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
      if (isTransient && attempt < retries) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw new Error('AI Tutor is temporarily busy. Please click the button again in a few seconds.');
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured.' }, { status: 500 });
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

      if (responseStyle === 'summary') {
        prompt = `You are a supportive WAEC, NECO, and JAMB personal tutor for Nigerian secondary school students.
${formattingRules}

${sourceContext}
Student's typed question/note: ${questionText || 'Please solve the question shown in the uploaded image.'}

Give a concise Summary Response (maximum 5-7 lines total):
1. Final Answer (clearly stated upfront)
2. Core Rule / Formula Used (1-2 sentences)
3. Key Steps at a Glance (2-3 short bullet lines)`;
      } else {
        prompt = `You are a supportive, encouraging WAEC, NECO, and JAMB personal tutor for Nigerian secondary school students.
${formattingRules}

${sourceContext}
Student's typed question/note: ${questionText || 'Please solve the question shown in the uploaded image.'}

Provide a Detailed Step-by-Step Response:
1. Question Summary & Key Concept/Formula
2. Step-by-Step Working (break every calculation or grammar rule down clearly)
3. Final Answer clearly highlighted
4. Quick WAEC/JAMB Exam Tip to avoid common mistakes`;
      }
    } else {
      const answerHint = correctAnswer
        ? `Official Answer Key: ${correctAnswer}`
        : 'Determine the right option carefully from the choices A-D above and state it clearly first.';

      prompt = `You are a supportive WAEC, NECO, and JAMB learning coach. A student clicked "Reveal Answer & Explain Why" to learn from this practice question.
${formattingRules}

Topic: ${topic || 'General'}
Question: ${questionText}
Options: ${JSON.stringify(options)}
${answerHint}
Student's Selected Option: ${studentAnswer || 'Did not pick an option yet (learning directly)'}

Provide a clear, encouraging breakdown:
1. Right Answer & Why It Is Correct (state the exact option letter and text, then explain the rule or working step-by-step).
2. Why the Other Options Are Incorrect (briefly show why each distractor fails so the student learns to spot exam traps).
3. Memory Hook / Exam Tip for WAEC, NECO, or JAMB.`;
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

    const response = await generateWithRetry(ai, contents);
    return NextResponse.json({ explanation: response.text });
  } catch (error: any) {
    const rawMsg = String(error?.message || '');
    const friendlyMsg =
      rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand')
        ? 'Google AI is experiencing a momentary traffic spike. Please wait 5 seconds and click the button again.'
        : rawMsg || 'Failed to generate AI tutor explanation.';
    return NextResponse.json({ error: friendlyMsg }, { status: 500 });
  }
}