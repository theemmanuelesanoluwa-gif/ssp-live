'use client';

import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  );
}

function cleanTutorText(raw: string): string {
  return raw
    .replace(/\$\$/g, '')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1 / $2)')
    .replace(/\\mathbf\{([^}]+)\}/g, '$1')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\quad/g, ' ')
    .replace(/^#{1,4}\s*/gm, '')
    .replace(/^---$/gm, '')
    .replace(/\*\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getRawAnswerKey(q: any): string {
  return String(q?.correct_answer ?? q?.answer ?? q?.correct_option ?? '').trim();
}

function isOptionCorrect(optionFullText: string, optionIndex: number, q: any): boolean {
  const rawKey = getRawAnswerKey(q);
  if (!rawKey) return false;

  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\.\)\:\-\,\;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const cleanCorrect = normalize(rawKey);
  const cleanOpt = normalize(optionFullText);
  const letter = ['a', 'b', 'c', 'd', 'e'][optionIndex] || '';

  const optBody = cleanOpt.replace(/^(option\s*)?[a-e]\s+/i, '').trim();
  const correctBody = cleanCorrect.replace(/^(option\s*)?[a-e]\s+/i, '').trim();

  return (
    cleanCorrect === letter ||
    cleanCorrect === `option ${letter}` ||
    cleanCorrect.startsWith(`${letter} `) ||
    cleanCorrect === cleanOpt ||
    (optBody.length > 0 && optBody === correctBody) ||
    (optBody.length > 0 && optBody === cleanCorrect)
  );
}

export default function SSPStudentPortal() {
  const [logoFailed, setLogoFailed] = useState(false);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [questions, setQuestions] = useState<any[]>([]);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<Record<string, number>>({});
  const [revealedQuestions, setRevealedQuestions] = useState<Record<string, boolean>>({});
  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [loadingAiId, setLoadingAiId] = useState<string | null>(null);
  const [quizStartTime, setQuizStartTime] = useState<number>(0);

  // Homework Helper + Response Mode + Screenshot Upload State
  const [homeworkText, setHomeworkText] = useState('');
  const [homeworkResponseStyle, setHomeworkResponseStyle] = useState<'detailed' | 'summary'>('detailed');
  const [homeworkImagePreview, setHomeworkImagePreview] = useState<string | null>(null);
  const [homeworkImageBase64, setHomeworkImageBase64] = useState<string | null>(null);
  const [homeworkImageMime, setHomeworkImageMime] = useState<string>('image/jpeg');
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
    setSelectedOptionIdx({});
    setRevealedQuestions({});
    setAiExplanations({});
    setStudyPlan('');
    setQuizStartTime(Date.now());
    const supabase = getSupabase();
    const { data } = await supabase
      .from('questions')
      .select('*')
      .eq('subject_id', subjectId)
      .limit(10);
    setQuestions(data || []);
  }

  function getOptionsArray(q: any): string[] {
    if (Array.isArray(q.options)) return q.options.map(String);
    if (typeof q.options === 'object' && q.options !== null) {
      return Object.entries(q.options).map(([k, v]) => `${k}. ${v}`);
    }
    return [];
  }

  async function handleRevealAndExplain(q: any) {
    setRevealedQuestions((prev) => ({ ...prev, [q.id]: true }));
    if (aiExplanations[q.id] && !aiExplanations[q.id].startsWith('Error:')) return;

    setLoadingAiId(q.id);
    const optionsList = getOptionsArray(q);
    const chosenIdx = selectedOptionIdx[q.id];
    const studentPickedText =
      chosenIdx !== undefined && optionsList[chosenIdx]
        ? optionsList[chosenIdx]
        : 'Not selected yet (student clicked Reveal Answer directly to learn)';

    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: q.question_text,
          options: optionsList,
          correctAnswer: getRawAnswerKey(q),
          studentAnswer: studentPickedText,
          topic: q.topic || 'General',
        }),
      });
      const data = await res.json();
      setAiExplanations((prev) => ({
        ...prev,
        [q.id]: data.explanation
          ? cleanTutorText(data.explanation)
          : `Error: ${data.error || 'Could not generate AI explanation.'}`,
      }));
    } catch {
      setAiExplanations((prev) => ({
        ...prev,
        [q.id]: 'Error: Network error contacting AI Tutor. Please click again to retry.',
      }));
    } finally {
      setLoadingAiId(null);
    }
  }

  function handleHomeworkImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setHomeworkImageMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      setHomeworkImagePreview(dataUrl);
      setHomeworkImageBase64(dataUrl.split(',')[1]);
    };
    reader.readAsDataURL(file);
  }

  function clearHomeworkImage() {
    setHomeworkImagePreview(null);
    setHomeworkImageBase64(null);
  }

  async function handleHomeworkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!homeworkText.trim() && !homeworkImageBase64) return;
    setLoadingHomework(true);
    setHomeworkAnswer('');
    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: homeworkText,
          responseStyle: homeworkResponseStyle,
          imageBase64: homeworkImageBase64,
          imageMimeType: homeworkImageMime,
          mode: 'homework',
        }),
      });
      const data = await res.json();
      setHomeworkAnswer(
        data.explanation
          ? cleanTutorText(data.explanation)
          : `Error: ${data.error || 'No response generated.'}`
      );
    } catch {
      setHomeworkAnswer('Network error reaching AI Homework Tutor.');
    } finally {
      setLoadingHomework(false);
    }
  }

  async function handleGenerateStudyPlan() {
    setLoadingPlan(true);
    try {
      const currentSubject = subjects.find((s) => s.id === selectedSubjectId);
      const correctCount = questions.filter((q) => {
        const opts = getOptionsArray(q);
        const idx = selectedOptionIdx[q.id];
        return idx !== undefined && opts[idx] && isOptionCorrect(opts[idx], idx, q);
      }).length;

      const res = await fetch('/api/ai/study-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: currentSubject ? `${currentSubject.name} (${currentSubject.class_level})` : 'WAEC/JAMB Prep',
          totalQuestions: questions.length,
          correctCount,
          timeTakenSeconds: Math.round((Date.now() - quizStartTime) / 1000),
        }),
      });
      const data = await res.json();
      setStudyPlan(
        data.plan ? cleanTutorText(data.plan) : `Error: ${data.error || 'Unable to generate study plan.'}`
      );
    } catch {
      setStudyPlan('Network error generating study plan.');
    } finally {
      setLoadingPlan(false);
    }
  }

  const currentSubjectObj = subjects.find((s) => s.id === selectedSubjectId);
  const attemptedCount = Object.keys(selectedOptionIdx).length;
  const correctCount = questions.filter((q) => {
    const opts = getOptionsArray(q);
    const idx = selectedOptionIdx[q.id];
    return idx !== undefined && opts[idx] && isOptionCorrect(opts[idx], idx, q);
  }).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-slate-50 to-emerald-50 text-slate-900">
      {/* Top Hero Navigation Bar with Custom Brand Logo */}
      <header className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-blue-900 text-white shadow-lg">
        <div className="max-w-5xl mx-auto px-5 py-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-white p-1.5 shadow-md flex items-center justify-center shrink-0 overflow-hidden">
            {!logoFailed ? (
              <img
                src="/logo.png"
                alt="Student Support Platform Logo"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <span className="text-3xl">🎓</span>
            )}
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-indigo-100 text-xs font-semibold tracking-wide uppercase">
              <span>Smart Study Companion</span>
              <span>•</span>
              <span>JSS1 – SSS3 • WAEC • NECO • JAMB</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Student Support Platform (SSP)
            </h1>
            <p className="text-indigo-200 text-sm">
              Learn by understanding—attempt questions, reveal answers with AI explanations, or snap any homework problem.
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 py-8 space-y-8">
        {/* Subject & Class Selector Card */}
        <section className="bg-white/95 backdrop-blur p-6 rounded-2xl shadow-sm border border-indigo-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1">
            <label className="block text-xs font-bold uppercase tracking-wider text-indigo-700 mb-2">
              Choose Subject &amp; Class Level
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full p-3.5 rounded-xl border-2 border-indigo-100 bg-slate-50 font-semibold text-slate-800 focus:border-indigo-500 focus:bg-white outline-none transition"
            >
              {subjects.length === 0 && <option value="">Loading subjects from Supabase...</option>}
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name} — {sub.class_level}
                </option>
              ))}
            </select>
          </div>

          {questions.length > 0 && (
            <div className="flex items-center gap-3 bg-indigo-50 px-4 py-3 rounded-xl border border-indigo-100">
              <div>
                <p className="text-xs font-semibold text-indigo-600 uppercase">Learning Progress</p>
                <p className="text-lg font-extrabold text-indigo-950">
                  {attemptedCount} / {questions.length} Attempted
                  {attemptedCount > 0 && (
                    <span className="ml-2 text-sm font-bold text-emerald-700">
                      ({correctCount} Got Right)
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Guided Practice & Learning Section */}
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              {currentSubjectObj
                ? `${currentSubjectObj.name} (${currentSubjectObj.class_level}) Guided Practice`
                : 'Guided Practice'}
            </h2>
            <p className="text-sm text-slate-600">
              Pick an option to check yourself, or click{' '}
              <span className="font-semibold text-indigo-700">Reveal Answer &amp; Explain Why</span> anytime to learn.
            </p>
          </div>

          {questions.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2">
              <p className="font-semibold text-slate-700">No practice questions added for this subject yet.</p>
              <p className="text-sm text-slate-500">
                Questions added by the curriculum administrator will appear here automatically.
              </p>
            </div>
          ) : (
            questions.map((q, idx) => {
              const optionsList = getOptionsArray(q);
              const chosenIdx = selectedOptionIdx[q.id];
              const hasAttempted = chosenIdx !== undefined;
              const isRevealed = !!revealedQuestions[q.id];
              const rawAnswerKey = getRawAnswerKey(q);
              const hasMatchedRightOption = optionsList.some((opt, oIdx) => isOptionCorrect(opt, oIdx, q));
              const studentGotItRight =
                hasAttempted && optionsList[chosenIdx]
                  ? isOptionCorrect(optionsList[chosenIdx], chosenIdx, q)
                  : false;

              return (
                <div
                  key={q.id}
                  className="bg-white p-6 md:p-7 rounded-2xl shadow-sm border border-slate-200/90 hover:border-indigo-200 transition space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white font-bold text-sm flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <p className="font-semibold text-base md:text-lg text-slate-900 leading-snug">
                        {q.question_text}
                      </p>
                    </div>
                    {q.topic && (
                      <span className="text-xs font-semibold px-3 py-1 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-full shrink-0">
                        {q.topic}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {optionsList.map((opt: string, oIdx: number) => {
                      const isThisSelected = chosenIdx === oIdx;
                      const isThisRightOption = isOptionCorrect(opt, oIdx, q);
                      const showAsCorrect = (hasAttempted || isRevealed) && isThisRightOption;
                      const showAsWrong = isThisSelected && hasMatchedRightOption && !isThisRightOption;

                      let cardStyle =
                        'border-slate-200 bg-slate-50/60 hover:bg-indigo-50/50 hover:border-indigo-300 text-slate-800';
                      if (showAsCorrect) {
                        cardStyle = 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/20';
                      } else if (showAsWrong) {
                        cardStyle = 'border-rose-400 bg-rose-50 text-rose-950';
                      } else if (isThisSelected) {
                        cardStyle = 'border-indigo-600 bg-indigo-50 text-indigo-950';
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() =>
                            setSelectedOptionIdx((prev) => ({
                              ...prev,
                              [q.id]: oIdx,
                            }))
                          }
                          className={`text-left p-3.5 rounded-xl border-2 font-medium text-sm md:text-base flex items-center justify-between gap-2 transition cursor-pointer ${cardStyle}`}
                        >
                          <span>{opt}</span>
                          {showAsCorrect && (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white shrink-0">
                              ✓ Correct
                            </span>
                          )}
                          {showAsWrong && (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-rose-600 text-white shrink-0">
                              ✗ Your Pick
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {(hasAttempted || isRevealed) && (
                    <div
                      className={`p-3.5 rounded-xl text-sm font-medium ${
                        studentGotItRight
                          ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                          : 'bg-amber-50 border border-amber-200 text-amber-950'
                      }`}
                    >
                      {studentGotItRight ? (
                        <span>
                          🎉 <strong>Spot on!</strong> You got it right ({rawAnswerKey}). Click the button below to see the full breakdown and exam tip.
                        </span>
                      ) : hasMatchedRightOption ? (
                        hasAttempted ? (
                          <span>
                            💡 <strong>Good try!</strong> The right answer is highlighted in green (<strong>{rawAnswerKey}</strong>). Click <strong>Explain Why</strong> below to master the rule.
                          </span>
                        ) : (
                          <span>
                            📖 <strong>Answer Revealed:</strong> The right answer is <strong>{rawAnswerKey}</strong>. Read the AI Tutor breakdown below to understand why.
                          </span>
                        )
                      ) : (
                        <span>
                          📖 <strong>Let&apos;s break this down:</strong> Click <strong>Explain Why</strong> below to have the AI Tutor solve and explain the right option step-by-step.
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleRevealAndExplain(q)}
                      disabled={loadingAiId === q.id}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-indigo-600 text-white rounded-xl shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition cursor-pointer"
                    >
                      <span>✨</span>
                      <span>
                        {loadingAiId === q.id
                          ? 'AI Tutor is Explaining Why...'
                          : isRevealed || hasAttempted
                          ? 'Explain Why This Is the Answer'
                          : 'Reveal Answer & Explain Why'}
                      </span>
                    </button>
                  </div>

                  {aiExplanations[q.id] && (
                    <div className="p-5 bg-gradient-to-br from-indigo-50 to-blue-50/70 border border-indigo-200 rounded-xl space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                        <span>🧠 AI Tutor Step-by-Step Breakdown</span>
                      </div>
                      <div className="text-sm md:text-base whitespace-pre-wrap leading-relaxed text-slate-800">
                        {aiExplanations[q.id]}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {questions.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-amber-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-slate-900">Need a Personal Study Timetable?</h3>
                <p className="text-xs md:text-sm text-slate-600">
                  Generate a custom 7-day revision plan tailored to your practice progress in this subject.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateStudyPlan}
                disabled={loadingPlan}
                className="px-5 py-3 bg-amber-500 text-slate-950 font-bold text-sm rounded-xl shadow-sm hover:bg-amber-400 disabled:opacity-60 transition shrink-0 cursor-pointer"
              >
                {loadingPlan ? 'Building Your 7-Day Plan...' : '📅 Generate AI Study Coach Plan'}
              </button>
            </div>
          )}

          {studyPlan && (
            <div className="bg-amber-50 border border-amber-200 p-6 rounded-2xl whitespace-pre-wrap leading-relaxed text-sm md:text-base text-slate-900 shadow-sm">
              <h3 className="font-extrabold text-amber-950 text-base mb-2">
                📅 Your Personalized 7-Day AI Study Coach Plan
              </h3>
              {studyPlan}
            </div>
          )}
        </section>

        {/* Ask the AI Homework Tutor (Response Style Dropdown + Text + Screenshot Upload) */}
        <section className="bg-white p-6 md:p-8 rounded-2xl shadow-md border border-indigo-100 space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                📸 Snap or Type Any Question
              </span>
              <h2 className="text-xl md:text-2xl font-extrabold text-slate-900">
                Ask the AI Homework Tutor
              </h2>
              <p className="text-sm text-slate-600">
                Upload a screenshot/photo of a math or science question—or type it below—and choose how you want the answer delivered.
              </p>
            </div>

            <div className="w-full md:w-72 shrink-0">
              <label className="block text-xs font-bold uppercase tracking-wider text-indigo-700 mb-1.5">
                Answer Format
              </label>
              <select
                value={homeworkResponseStyle}
                onChange={(e) => setHomeworkResponseStyle(e.target.value as 'detailed' | 'summary')}
                className="w-full p-3 rounded-xl border-2 border-indigo-100 bg-indigo-50/50 font-semibold text-sm text-slate-800 focus:border-indigo-500 focus:bg-white outline-none transition"
              >
                <option value="detailed">1. Detailed response (Step-by-step)</option>
                <option value="summary">2. Summary response</option>
              </select>
            </div>
          </div>

          <form onSubmit={handleHomeworkSubmit} className="space-y-4">
            <div className="border-2 border-dashed border-indigo-200 rounded-xl p-4 bg-indigo-50/40 hover:bg-indigo-50/70 transition">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-sm text-slate-700">
                  <p className="font-semibold text-indigo-950">Upload a Screenshot or Photo of Your Question</p>
                  <p className="text-xs text-slate-500">
                    Supports PNG, JPG, or phone camera photos (Mathematics, Physics, Chemistry, English, etc.)
                  </p>
                </div>
                <label className="inline-flex items-center justify-center px-4 py-2.5 bg-white border border-indigo-300 text-indigo-700 font-semibold text-sm rounded-xl shadow-xs hover:bg-indigo-50 cursor-pointer shrink-0">
                  <span>📷 Choose Image / Screenshot</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleHomeworkImageChange}
                    className="hidden"
                  />
                </label>
              </div>

              {homeworkImagePreview && (
                <div className="mt-4 relative inline-block">
                  <img
                    src={homeworkImagePreview}
                    alt="Uploaded homework question"
                    className="max-h-56 rounded-xl border border-slate-300 shadow-sm"
                  />
                  <button
                    type="button"
                    onClick={clearHomeworkImage}
                    className="mt-2 block text-xs font-semibold text-rose-600 hover:underline"
                  >
                    ✕ Remove uploaded image
                  </button>
                </div>
              )}
            </div>

            <textarea
              rows={3}
              value={homeworkText}
              onChange={(e) => setHomeworkText(e.target.value)}
              placeholder="Type your question here (or add a note like 'Solve question 4 in the screenshot' if you uploaded an image)..."
              className="w-full p-4 rounded-xl border-2 border-slate-200 focus:border-indigo-500 outline-none text-sm md:text-base"
            />

            <button
              type="submit"
              disabled={loadingHomework || (!homeworkText.trim() && !homeworkImageBase64)}
              className="w-full sm:w-auto px-6 py-3.5 bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-bold text-sm md:text-base rounded-xl shadow hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50 transition cursor-pointer"
            >
              {loadingHomework
                ? homeworkResponseStyle === 'summary'
                  ? 'Preparing Quick Summary...'
                  : 'Analyzing & Solving Step-by-Step...'
                : homeworkResponseStyle === 'summary'
                ? '⚡ Get Summary Response'
                : '🚀 Solve Step-by-Step'}
            </button>
          </form>

          {homeworkAnswer && (
            <div className="p-5 md:p-6 bg-slate-50 border-2 border-indigo-100 rounded-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                {homeworkResponseStyle === 'summary' ? '⚡ Quick Summary Solution' : '✅ Detailed Step-by-Step Solution'}
              </p>
              <div className="text-sm md:text-base whitespace-pre-wrap leading-relaxed text-slate-800">
                {homeworkAnswer}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}