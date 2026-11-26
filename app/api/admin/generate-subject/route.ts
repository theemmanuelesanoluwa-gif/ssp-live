import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (!supabaseUrl || !serviceRoleKey || !geminiKey) {
      return NextResponse.json(
        { error: 'Missing Supabase or Gemini environment variables on server.' },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const ai = new GoogleGenAI({ apiKey: geminiKey });

    const { subjectName, classLevel, curriculumText, imageBase64, imageMimeType, questionCount } =
      await req.json();

    // 1. Find existing subject or create a brand-new subject dynamically
    let { data: existingSubject } = await supabaseAdmin
      .from('subjects')
      .select('id, name')
      .ilike('name', subjectName)
      .eq('class_level', classLevel)
      .maybeSingle();

    let subjectId = existingSubject?.id;

    if (!subjectId) {
      const { data: newSubject, error: createError } = await supabaseAdmin
        .from('subjects')
        .insert({
          name: subjectName,
          class_level: classLevel,
        })
        .select('id')
        .single();

      if (createError) {
        return NextResponse.json({ error: createError.message }, { status: 500 });
      }
      subjectId = newSubject.id;
    }

    // 2. Generate structured WAEC/NECO/JAMB questions from text and/or uploaded curriculum image
    const instruction = `You are a Nigerian WAEC, NECO, and JAMB curriculum specialist.
Subject: ${subjectName}
Class Level: ${classLevel}
Syllabus/Notes: ${curriculumText || 'Use standard Nigerian NERDC / WAEC / JAMB syllabus for this subject and class.'}

Generate ${questionCount || 5} multiple-choice exam questions aligned with this curriculum.
Return ONLY valid JSON (no markdown fences) as an array of objects with this exact structure:
[
  {
    "topic": "Specific syllabus topic",
    "question_text": "Full clear question text",
    "options": ["A. Option 1", "B. Option 2", "C. Option 3", "D. Option 4"],
    "correct_answer": "A",
    "difficulty": "medium"
  }
]`;

    const contents: any[] = [instruction];
    if (imageBase64) {
      contents.push({
        inlineData: {
          data: imageBase64,
          mimeType: imageMimeType || 'image/jpeg',
        },
      });
    }

    const aiResponse = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents,
    });

    const rawText = (aiResponse.text || '[]')
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim();

    const generatedQuestions = JSON.parse(rawText);

    const rowsToInsert = generatedQuestions.map((q: any) => ({
      subject_id: subjectId,
      topic: q.topic || subjectName,
      question_text: q.question_text,
      options: q.options,
      correct_answer: q.correct_answer,
      difficulty: q.difficulty || 'medium',
    }));

    const { error: insertError } = await supabaseAdmin.from('questions').insert(rowsToInsert);

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      subjectName,
      insertedCount: rowsToInsert.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to generate subject curriculum.' },
      { status: 500 }
    );
  }
}