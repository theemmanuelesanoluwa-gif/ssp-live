'use client';

import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  );
}

export default function SSPStudentPortal() {
  const [subjects, setSubjects] = useState<any[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [quizStartTime, setQuizStartTime] = useState<number>(0);
  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [loadingAiId, setLoadingAiId] = useState<string | null>(null);

  // Homework Helper State
  const [homeworkText, setHomeworkText] = useState('');
  const [homeworkAnswer, setHomeworkAnswer] = useState('');
  const [loadingHomework, setLoadingHomework] = useState(false);

  // Study Coach State
  const [studyPlan, setStudyPlan] = useState<string>('');
  const [loadingPlan, setLoadingPlan] = useState(false);

  useEffect(() => {
    setQuizStartTime(Date.now());
    loadSubjects();
  }, []);

  useEffect(() => {
    if (selectedSubjectId) {
      loadQuestions(selectedSubjectId);
    }
  }, [selectedSubjectId]);

  async function loadSubjects() {
    const supabase = getSupabase();
    const { data } = await supabase
      .from('subjects')
      .select('*')
      .order('name', { ascending: true });
    if (data && data.length > 0) {
      setSubjects(data);
      setSelectedSubjectId(data[0].id);
    }
  }

  async function loadQuestions(subjectId: string) {
    setSubmitted(false);
    setAnswers({});
    setAiExplanations({});
    setQuizStartTime(Date.now());
    const supabase = getSupabase();
    const { data } = await supabase
      .from('questions')
      .select('*')
      .eq('subject_id', subjectId)
      .limit(10);
    setQuestions(data || []);
  }

  async function handleExplainStepByStep(q: any) {
    setLoadingAiId(q.id);
    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: q.question_text,
          options: q.options,
          correctAnswer: q.correct_answer,
          studentAnswer: answers[q.id] || 'Not answered yet',
          topic: q.topic || 'General',
        }),
      });
      const data = await res.json();
      setAiExplanations((prev) => ({
        ...prev,
        [q.id]: data.explanation || data.error || 'Could not generate breakdown.',
      }));
    } catch {
      setAiExplanations((prev) => ({
        ...prev,
        [q.id]: 'Network error contacting AI Tutor.',
      }));
    } finally {
      setLoadingAiId(null);
    }
  }

  async function handleHomeworkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!homeworkText.trim()) return;
    setLoadingHomework(true);
    setHomeworkAnswer('');
    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: homeworkText,
          mode: 'homework',
        }),
      });
      const data = await res.json();
      setHomeworkAnswer(data.explanation || data.error || 'No response generated.');
    } catch {
      setHomeworkAnswer('Error reaching AI Tutor.');
    } finally {
      setLoadingHomework(false);
    }
  }

  async function handleGenerateStudyPlan() {
    setLoadingPlan(true);
    try {
      const currentSubject = subjects.find((s) => s.id === selectedSubjectId);
      const score = questions.filter((q) => answers[q.id] === q.correct_answer).length;
      const res = await fetch('/api/ai/study-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: currentSubject ? `${currentSubject.name} (${currentSubject.class_level})` : 'WAEC/JAMB Prep',
          totalQuestions: questions.length,
          correctCount: score,
          timeTakenSeconds: Math.round((Date.now() - quizStartTime) / 1000),
        }),
      });
      const data = await res.json();
      setStudyPlan(data.plan || data.error || 'Unable to generate study plan.');
    } catch {
      setStudyPlan('Error generating study plan.');
    } finally {
      setLoadingPlan(false);
    }
  }

  const scoreCount = questions.filter((q) => answers[q.id] === q.correct_answer).length;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <h1 className="text-3xl font-bold text-indigo-700">Student Support Platform (SSP)</h1>
            <p className="text-slate-600 mt-1">WAEC • NECO • JAMB Step-by-Step AI Exam &amp; Homework Tutor</p>
          </div>
          <a
            href="/admin"
            className="inline-block px-4 py-2 text-sm font-medium bg-slate-800 text-white rounded-lg hover:bg-slate-700"
          >
            Admin Curriculum Portal →
          </a>
        </header>

        {/* Subject Selector */}
        <section className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Select Subject &amp; Class Level
          </label>
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="w-full p-3 border border-slate-300 rounded-lg bg-white text-slate-900"
          >
            {subjects.length === 0 && <option value="">Loading subjects from Supabase...</option>}
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name} — {sub.class_level}
              </option>
            ))}
          </select>
        </section>

        {/* Practice Questions Section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-800">Practice Assessment</h2>
            {submitted && (
              <span className="px-4 py-1.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold text-sm">
                Score: {scoreCount} / {questions.length}
              </span>
            )}
          </div>

          {questions.length === 0 ? (
            <div className="bg-white p-6 rounded-xl border border-slate-200 text-slate-500">
              No questions found for this subject yet. Add questions via the Admin Curriculum Portal.
            </div>
          ) : (
            questions.map((q, idx) => {
              const optionsList = Array.isArray(q.options)
                ? q.options
                : typeof q.options === 'object' && q.options !== null
                ? Object.entries(q.options).map(([k, v]) => `${k}. ${v}`)
                : [];

              return (
                <div key={q.id} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
                  <div className="flex justify-between items-start gap-2">
                    <p className="font-semibold text-slate-900">
                      {idx + 1}. {q.question_text}
                    </p>
                    {q.topic && (
                      <span className="text-xs px-2.5 py-1 bg-slate-100 text-slate-600 rounded-md shrink-0">
                        {q.topic}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {optionsList.map((opt: string, oIdx: number) => {
                      const optValue = opt.split('.')[0].trim();
                      const isSelected = answers[q.id] === optValue || answers[q.id] === opt;
                      return (
                        <label
                          key={oIdx}
                          className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer ${
                            isSelected ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            checked={isSelected}
                            onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: optValue }))}
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>

                  {submitted && (
                    <div className="text-sm font-medium">
                      {answers[q.id] === q.correct_answer ? (
                        <p className="text-emerald-700">✓ Correct! ({q.correct_answer})</p>
                      ) : (
                        <p className="text-rose-700">✗ Correct Answer: {q.correct_answer}</p>
                      )}
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => handleExplainStepByStep(q)}
                      disabled={loadingAiId === q.id}
                      className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {loadingAiId === q.id ? 'Generating Step-by-Step...' : 'Break Down Step-by-Step with AI'}
                    </button>
                  </div>

                  {aiExplanations[q.id] && (
                    <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-lg text-sm whitespace-pre-wrap text-slate-800">
                      {aiExplanations[q.id]}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {questions.length > 0 && (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setSubmitted(true)}
                className="px-6 py-3 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700"
              >
                Submit Practice Answers
              </button>
              <button
                type="button"
                onClick={handleGenerateStudyPlan}
                disabled={loadingPlan}
                className="px-6 py-3 bg-amber-600 text-white font-semibold rounded-lg hover:bg-amber-700 disabled:opacity-50"
              >
                {loadingPlan ? 'Building Study Plan...' : 'Generate AI Study Coach Timetable'}
              </button>
            </div>
          )}

          {studyPlan && (
            <div className="bg-amber-50 border border-amber-200 p-6 rounded-xl whitespace-pre-wrap text-sm text-slate-900">
              <h3 className="font-bold text-amber-900 mb-2">Your Personalized AI Study Coach Plan</h3>
              {studyPlan}
            </div>
          )}
        </section>

        {/* Direct Homework Solver */}
        <section className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
          <h2 className="text-xl font-bold text-slate-800">Ask the AI Homework Tutor</h2>
          <form onSubmit={handleHomeworkSubmit} className="space-y-3">
            <textarea
              rows={3}
              value={homeworkText}
              onChange={(e) => setHomeworkText(e.target.value)}
              placeholder="Paste any WAEC, NECO, JAMB, or school homework question here for a step-by-step walkthrough..."
              className="w-full p-3 border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              disabled={loadingHomework}
              className="px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {loadingHomework ? 'Solving Step-by-Step...' : 'Solve Homework Step-by-Step'}
            </button>
          </form>
          {homeworkAnswer && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm whitespace-pre-wrap">
              {homeworkAnswer}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}