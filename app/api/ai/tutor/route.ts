import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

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

Give a concise **Summary Response** (maximum 5–7 lines total):
1. Final Answer (clearly stated upfront)
2. Core Rule / Formula Used (1–2 sentences)
3. Key Steps at a Glance (2–3 short bullet lines)`;
      } else {
        prompt = `You are a supportive, encouraging WAEC, NECO, and JAMB personal tutor for Nigerian secondary school students.
${formattingRules}

${sourceContext}
Student's typed question/note: ${questionText || 'Please solve the question shown in the uploaded image.'}

Provide a **Detailed Step-by-Step Response**:
1. Question Summary & Key Concept/Formula
2. Step-by-Step Working (break every calculation or grammar rule down clearly)
3. Final Answer clearly highlighted
4. Quick WAEC/JAMB Exam Tip to avoid common mistakes`;
      }
    } else {
      prompt = `You are a supportive WAEC, NECO, and JAMB learning coach. A student clicked "Reveal Answer & Explain Why" to learn from this practice question.
${formattingRules}

Topic: ${topic || 'General'}
Question: ${questionText}
Options: ${JSON.stringify(options)}
Official Correct Answer: ${correctAnswer}
Student's Selected Option: ${studentAnswer || 'Did not pick an option yet (learning directly)'}

Provide a clear, encouraging breakdown:
1. Why "${correctAnswer}" is the Right Answer (explain the exact rule, definition, or working step-by-step).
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

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents,
    });

    return NextResponse.json({ explanation: response.text });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to generate AI tutor explanation.' },
      { status: 500 }
    );
  }
}