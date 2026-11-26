'use client';

import React, { useState } from 'react';

export default function AdminCurriculumPortal() {
  const [subjectName, setSubjectName] = useState('');
  const [classLevel, setClassLevel] = useState('SSS3');
  const [curriculumText, setCurriculumText] = useState('');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [questionCount, setQuestionCount] = useState(5);
  const [loading, setLoading] = useState(false);
  const [resultMessage, setResultMessage] = useState('');

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageMimeType(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = (reader.result as string).split(',')[1];
      setImageBase64(base64String);
    };
    reader.readAsDataURL(file);
  }

  async function handleGenerateCurriculum(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectName.trim()) {
      setResultMessage('Please enter a subject name.');
      return;
    }
    setLoading(true);
    setResultMessage('');

    try {
      const res = await fetch('/api/admin/generate-subject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: subjectName.trim(),
          classLevel,
          curriculumText,
          imageBase64,
          imageMimeType,
          questionCount,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setResultMessage(
          `Success! Created/updated "${data.subjectName} (${classLevel})" and published ${data.insertedCount} WAEC/JAMB-standard questions to the Student Portal.`
        );
        setCurriculumText('');
        setImageBase64(null);
      } else {
        setResultMessage(`Error: ${data.error || 'Failed to process curriculum.'}`);
      }
    } catch {
      setResultMessage('Network error connecting to Admin API.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6 md:p-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Admin Curriculum Command Center</h1>
            <p className="text-sm text-slate-600">
              Create any new subject and digitize syllabus text or textbook screenshots into live exam questions.
            </p>
          </div>
          <a href="/" className="text-sm font-medium text-indigo-600 hover:underline">
            ← Back to Student Portal
          </a>
        </header>

        <form
          onSubmit={handleGenerateCurriculum}
          className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Subject Name (Existing or Brand New)
              </label>
              <input
                type="text"
                required
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="e.g., Civic Education, Further Mathematics, Economics"
                className="w-full p-2.5 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Class / Exam Level</label>
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="JSS1">JSS1</option>
                <option value="JSS2">JSS2</option>
                <option value="JSS3">JSS3 (BECE)</option>
                <option value="SSS1">SSS1</option>
                <option value="SSS2">SSS2</option>
                <option value="SSS3">SSS3 (WAEC / NECO)</option>
                <option value="JAMB">JAMB UTME</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Paste Syllabus / Scheme of Work / Notes (Optional if uploading image)
            </label>
            <textarea
              rows={5}
              value={curriculumText}
              onChange={(e) => setCurriculumText(e.target.value)}
              placeholder="Paste topics, curriculum outlines, or lesson notes here..."
              className="w-full p-3 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Or Upload Curriculum Photo / Screenshot
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700"
              />
              {imageBase64 && <p className="text-xs text-emerald-700 mt-1">✓ Image attached and ready for AI OCR</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Number of Questions to Generate
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full p-2.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading
              ? 'AI is Creating Subject & Generating Questions...'
              : 'Create Subject & Publish Questions to Live Portal'}
          </button>

          {resultMessage && (
            <div className="p-4 rounded-lg bg-slate-100 border border-slate-300 text-sm font-medium">
              {resultMessage}
            </div>
          )}
        </form>
      </div>
    </main>
  );
}