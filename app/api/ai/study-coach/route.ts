import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured.' }, { status: 500 });
    }

    const ai = new GoogleGenAI({ apiKey });
    const { subjectName, totalQuestions, correctCount, timeTakenSeconds } = await req.json();

    const prompt = `You are a proactive WAEC/NECO/JAMB Academic Study Coach. A student just completed a practice session:
- Subject: ${subjectName}
- Score: ${correctCount} out of ${totalQuestions}
- Time Taken: ${timeTakenSeconds} seconds

Create a concise, actionable 7-day study and revision timetable tailored to this performance, including daily 45-minute focus blocks, exam speed tips, and active recall checkpoints.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return NextResponse.json({ plan: response.text });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to generate study plan.' },
      { status: 500 }
    );
  }
}