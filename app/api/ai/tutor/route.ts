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
    const { questionText, options, correctAnswer, studentAnswer, topic, mode } = body;

    const prompt =
      mode === 'homework'
        ? `You are an expert WAEC, NECO, and JAMB tutor for Nigerian secondary school students. Break down this homework problem step-by-step so the student understands the core concept, formula/rule, each working step, and the final answer clearly:\n\nQuestion: ${questionText}`
        : `You are an expert WAEC, NECO, and JAMB tutor. Explain this exam question step-by-step.\nTopic: ${topic}\nQuestion: ${questionText}\nOptions: ${JSON.stringify(
            options
          )}\nCorrect Answer: ${correctAnswer}\nStudent Selected: ${studentAnswer}\n\nProvide:\n1. The core rule or concept being tested.\n2. Clear step-by-step reasoning leading to the right answer.\n3. Why the other options are incorrect (and a gentle correction if the student picked the wrong option).`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return NextResponse.json({ explanation: response.text });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to generate AI tutor explanation.' },
      { status: 500 }
    );
  }
}