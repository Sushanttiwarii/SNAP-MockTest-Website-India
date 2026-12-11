
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

type TestResult = {
  score: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  total: number;
  percentage: number;
  section_scores: Record<string, number>;
};

const sectionNames = [
  'General English',
  'Analytical & Logical Reasoning',
  'Quantitative, DI & DS',
  'Ethics, Morality & Values'
];

export default function Result() {
  const { id } = useParams<{ id: string }>();
  const [result, setResult] = useState<TestResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) {
      setError('Invalid result link.');
      return;
    }

    try {
      const saved = sessionStorage.getItem('snap_result_' + id);
      if (!saved) {
        setError('Result is not available in this browser session. Please contact the administrator.');
        return;
      }

      const parsed = JSON.parse(saved) as TestResult;
      if (typeof parsed.score !== 'number') {
        throw new Error('Invalid result data.');
      }
      setResult(parsed);
    } catch {
      setError('Unable to read the result.');
    }
  }, [id]);

  if (error) {
    return (
      <main className="narrow">
        <div className="panel">
          <h2>Result unavailable</h2>
          <p className="error">{error}</p>
          <Link to="/" className="primary-btn">Go to Home</Link>
        </div>
      </main>
    );
  }

  if (!result) {
    return <main className="narrow"><div className="panel">Loading result...</div></main>;
  }

  const percentage = Math.max(0, Math.min(100, result.percentage));
  const attempted = result.correct + result.incorrect;
  const accuracy = attempted > 0 ? (result.correct / attempted) * 100 : 0;

  return (
    <main className="narrow result-page">
      <div className="panel">
        <div className="eyebrow">SNAP MOCK TEST · PERFORMANCE REPORT</div>
        <h1>Your Test Result</h1>
        <p className="muted">Your mock test has been submitted successfully.</p>

        <div className="result-hero">
          <div className="result-score">{result.score.toFixed(2)}</div>
          <div className="muted">Score out of {result.total}</div>
          <div className="result-percent">{percentage.toFixed(2)}%</div>
        </div>

        <div className="result-grid">
          <div className="result-stat">
            <strong>{result.correct}</strong>
            <span>Correct</span>
          </div>
          <div className="result-stat">
            <strong>{result.incorrect}</strong>
            <span>Incorrect</span>
          </div>
          <div className="result-stat">
            <strong>{result.unanswered}</strong>
            <span>Unanswered</span>
          </div>
          <div className="result-stat">
            <strong>{accuracy.toFixed(1)}%</strong>
            <span>Accuracy</span>
          </div>
        </div>

        <h3>Section-wise performance</h3>
        <div className="section-results">
          {sectionNames.map(section => {
            const score = Number(result.section_scores?.[section] ?? 0);
            const maximum = section === 'General English' || section === 'Ethics, Morality & Values' ? 10 : 20;
            const width = Math.max(0, Math.min(100, (score / maximum) * 100));

            return (
              <div className="section-result" key={section}>
                <div className="section-result-heading">
                  <strong>{section}</strong>
                  <span>{score.toFixed(2)} / {maximum}</span>
                </div>
                <div className="section-bar">
                  <div style={{ width: `${width}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="rules">
          <b>Scoring information</b>
          <p>Correct answer: +1 mark</p>
          <p>Incorrect answer: −0.25 mark</p>
          <p>Unanswered question: 0 marks</p>
        </div>

        <div className="result-actions">
          <Link to="/" className="primary-btn">Back to Home</Link>
          <button
            className="secondary-btn"
            type="button"
            onClick={() => window.print()}
          >
            Print Result
          </button>
        </div>
      </div>
    </main>
  );
}
