
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from './lib/supabase';

type ExamQuestion = {
  id: string;
  section: string;
  prompt: string;
  options: string[];
};

type AnswerMap = Record<string, number | null>;

type Surprise = {
  emoji: string;
  title: string;
  message: string;
  color: string;
};

const EXAM_DURATION = 60 * 60;

const surprises: Record<number, Surprise> = {
  10: {
    emoji: '💍',
    title: 'You Marry Me?',
    message: 'A little surprise for you! Will you say YES to more challenges?',
    color: '#db2777'
  },
  20: {
    emoji: '😂',
    title: 'Brain.exe Stopped Working',
    message: 'Too much thinking? Take a breath. Your brain deserves a reboot!',
    color: '#d97706'
  },
  30: {
    emoji: '🚀',
    title: 'Future CEO Loading...',
    message: 'Keep going! Your hard work is building your future.',
    color: '#2563eb'
  },
  40: {
    emoji: '🧠',
    title: 'Genius Alert!',
    message: 'You have made it this far. One more challenge. Keep going!',
    color: '#059669'
  },
  50: {
    emoji: '🏆',
    title: 'Legends Never Quit',
    message: 'Only 10 questions left. Finish strong!',
    color: '#7c3aed'
  }
};

export default function Exam() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();

  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [current, setCurrent] = useState(0);
  const [seconds, setSeconds] = useState(EXAM_DURATION);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [activeSurprise, setActiveSurprise] = useState<Surprise | null>(null);
  const [seenSurprises, setSeenSurprises] = useState<number[]>([]);

  const submitLock = useRef(false);
  const submitRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (!id) {
      setError('Invalid test link.');
      setLoading(false);
      return;
    }

    try {
      const storedQuestions = sessionStorage.getItem('snap_attempt_' + id);

      if (!storedQuestions) {
        setError('Test data was not found in this browser. Please start a new mock test.');
        setLoading(false);
        return;
      }

      const parsed = JSON.parse(storedQuestions) as ExamQuestion[];

      if (!Array.isArray(parsed) || parsed.length !== 60) {
        setError('The test question data is incomplete. Please start again.');
        setLoading(false);
        return;
      }

      const startedAt = Number(sessionStorage.getItem('snap_started_' + id));
      const elapsed = startedAt
        ? Math.floor((Date.now() - startedAt) / 1000)
        : 0;

      const remaining = Math.max(0, EXAM_DURATION - elapsed);

      const savedAnswers = sessionStorage.getItem('snap_answers_' + id);
      const restored: AnswerMap = savedAnswers ? JSON.parse(savedAnswers) : {};

      const savedSurprises = sessionStorage.getItem('snap_surprises_' + id);
      const restoredSurprises: number[] = savedSurprises
        ? JSON.parse(savedSurprises)
        : [];

      setQuestions(parsed);
      setAnswers(restored);
      setSeconds(remaining);
      setSeenSurprises(restoredSurprises);
      setLoading(false);
    } catch {
      setError('Unable to load the test. Please start a new mock test.');
      setLoading(false);
    }
  }, [id]);

  const submitExam = useCallback(async () => {
    if (!id || submitLock.current) return;

    if (!supabase) {
      setError('Supabase is not configured. Your answers could not be submitted.');
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    setError('');

    try {
      const payload = questions.map(question => ({
        question_id: question.id,
        selected_option: answers[question.id] ?? null
      }));

      const { data, error: rpcError } = await supabase.rpc(
        'submit_mock_attempt',
        {
          p_attempt_id: id,
          p_answers: payload
        }
      );

      if (rpcError) throw rpcError;

      const result = Array.isArray(data) ? data[0] : data;

      if (!result || typeof result.score !== 'number') {
        throw new Error('The server did not return a valid result.');
      }

      sessionStorage.setItem('snap_result_' + id, JSON.stringify(result));
      sessionStorage.setItem('snap_answers_' + id, JSON.stringify(answers));

      nav('/result/' + id, { replace: true });
    } catch (err) {
      submitLock.current = false;
      setSubmitting(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Submission failed. Please try again.'
      );
    }
  }, [id, questions, answers, nav]);

  useEffect(() => {
    submitRef.current = submitExam;
  }, [submitExam]);

  useEffect(() => {
    if (loading || error || submitting) return;

    if (seconds <= 0) {
      void submitRef.current();
      return;
    }

    const timer = window.setInterval(() => {
      setSeconds(previous => {
        if (previous <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return previous - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [seconds, loading, error, submitting]);

  // Show a surprise whenever the student reaches question 11, 21, 31, 41 or 51.
  useEffect(() => {
    const milestone = current;

    if (
      milestone > 0 &&
      milestone % 10 === 0 &&
      surprises[milestone] &&
      !seenSurprises.includes(milestone)
    ) {
      setActiveSurprise(surprises[milestone]);
      setSeenSurprises(previous => {
        const updated = [...previous, milestone];
        sessionStorage.setItem(
          'snap_surprises_' + id,
          JSON.stringify(updated)
        );
        return updated;
      });
    }
  }, [current, seenSurprises, id]);

  function chooseAnswer(optionIndex: number) {
    const question = questions[current];
    if (!question || submitting) return;

    setAnswers(previous => {
      const updated = { ...previous, [question.id]: optionIndex };
      sessionStorage.setItem('snap_answers_' + id, JSON.stringify(updated));
      return updated;
    });
  }

  function clearAnswer() {
    const question = questions[current];
    if (!question) return;

    setAnswers(previous => {
      const updated = { ...previous, [question.id]: null };
      sessionStorage.setItem('snap_answers_' + id, JSON.stringify(updated));
      return updated;
    });
  }

  const answeredCount = questions.filter(
    q => answers[q.id] !== null && answers[q.id] !== undefined
  ).length;

  const currentQuestion = questions[current];
  const remainingCount = questions.length - answeredCount;

  const formatTime = (value: number) => {
    const h = Math.floor(value / 3600);
    const m = Math.floor((value % 3600) / 60);
    const s = value % 60;

    return [h, m, s]
      .map(v => String(v).padStart(2, '0'))
      .join(':');
  };

  if (loading) {
    return (
      <main className="narrow">
        <div className="panel">
          <p>Loading your test...</p>
        </div>
      </main>
    );
  }

  if (error && questions.length === 0) {
    return (
      <main className="narrow">
        <div className="panel">
          <h2>Unable to open test</h2>
          <p className="error">{error}</p>
          <Link className="primary-btn" to="/">Go to Home</Link>
        </div>
      </main>
    );
  }

  if (!currentQuestion) return null;

  return (
    <main className="exam-layout">
      {/* Surprise screen */}
      {activeSurprise && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="surprise-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(15, 23, 42, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              background: '#ffffff',
              color: '#172033',
              width: '100%',
              maxWidth: '440px',
              borderRadius: '24px',
              padding: '38px 28px',
              textAlign: 'center',
              boxShadow: '0 25px 80px rgba(0,0,0,0.3)',
              borderTop: `6px solid ${activeSurprise.color}`
            }}
          >
            <div style={{ fontSize: '64px', marginBottom: '15px' }}>
              {activeSurprise.emoji}
            </div>

            <div
              style={{
                fontSize: '12px',
                fontWeight: 800,
                letterSpacing: '2px',
                color: activeSurprise.color,
                marginBottom: '10px'
              }}
            >
              QUICK SURPRISE BREAK
            </div>

            <h2
              id="surprise-title"
              style={{
                fontSize: '28px',
                fontWeight: 800,
                margin: '0 0 12px'
              }}
            >
              {activeSurprise.title}
            </h2>

            <p
              style={{
                color: '#64748b',
                lineHeight: 1.7,
                marginBottom: '28px'
              }}
            >
              {activeSurprise.message}
            </p>

            <div
              style={{
                background: '#f1f5f9',
                borderRadius: '12px',
                padding: '12px',
                marginBottom: '22px',
                fontSize: '13px',
                color: '#475569'
              }}
            >
              You have answered {answeredCount} of 60 questions.
              <br />
              Your exam timer is still running.
            </div>

            <button
              type="button"
              onClick={() => setActiveSurprise(null)}
              style={{
                width: '100%',
                padding: '15px 20px',
                border: 0,
                borderRadius: '12px',
                background: activeSurprise.color,
                color: '#ffffff',
                fontSize: '16px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Continue Test →
            </button>
          </div>
        </div>
      )}

      <header className="exam-top">
        <div>
          <div className="eyebrow">SNAP MOCK TEST</div>
          <h2>Online Examination</h2>
          <p className="muted">60 Questions · 60 Minutes</p>
        </div>

        <div className={`timer ${seconds < 300 ? 'timer-warning' : ''}`}>
          <span>Time remaining</span>
          <strong>{formatTime(seconds)}</strong>
        </div>
      </header>

      <div className="progress">
        <div style={{ width: `${(answeredCount / 60) * 100}%` }} />
      </div>

      <div className="exam-main">
        <section className="question-card">
          <div className="question-meta">
            <span>Question {current + 1} of {questions.length}</span>
            <span>{currentQuestion.section}</span>
          </div>

          <h2>{currentQuestion.prompt}</h2>

          <div className="options">
            {currentQuestion.options.map((option, index) => (
              <button
                type="button"
                key={index}
                disabled={submitting}
                className={`option ${
                  answers[currentQuestion.id] === index ? 'selected' : ''
                }`}
                onClick={() => chooseAnswer(index)}
              >
                <span className="option-letter">
                  {String.fromCharCode(65 + index)}
                </span>
                <span>{option}</span>
              </button>
            ))}
          </div>

          <div className="q-actions">
            <button
              className="secondary-btn"
              type="button"
              onClick={clearAnswer}
              disabled={submitting}
            >
              Clear response
            </button>

            <div className="q-action-right">
              <button
                className="secondary-btn"
                type="button"
                disabled={current === 0}
                onClick={() => setCurrent(v => Math.max(0, v - 1))}
              >
                Previous
              </button>

              {current < questions.length - 1 ? (
                <button
                  className="primary-btn"
                  type="button"
                  onClick={() => setCurrent(v => Math.min(59, v + 1))}
                >
                  Save & Next →
                </button>
              ) : (
                <button
                  className="primary-btn"
                  type="button"
                  onClick={() => void submitExam()}
                  disabled={submitting}
                >
                  {submitting ? 'Submitting...' : 'Submit Test'}
                </button>
              )}
            </div>
          </div>

          {error && <p className="error">{error}</p>}
        </section>

        <aside className="palette">
          <h3>Question Palette</h3>
          <p className="muted">
            {answeredCount} answered · {remainingCount} unanswered
          </p>

          <div className="palette-grid">
            {questions.map((question, index) => {
              const answered =
                answers[question.id] !== null &&
                answers[question.id] !== undefined;

              return (
                <button
                  type="button"
                  key={question.id}
                  className={`palette-number ${
                    index === current ? 'current' : ''
                  } ${answered ? 'done' : ''}`}
                  onClick={() => setCurrent(index)}
                  aria-label={`Go to question ${index + 1}`}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>

          <div className="legend">
            <span><i className="legend-current" /> Current</span>
            <span><i className="legend-done" /> Answered</span>
            <span><i className="legend-empty" /> Unanswered</span>
          </div>

          <div className="rules">
            <b>Marking scheme</b>
            <p>Correct: +1</p>
            <p>Incorrect: −0.25</p>
            <p>Unanswered: 0</p>
          </div>

          <button
            type="button"
            className="primary-btn full submit-wide"
            onClick={() => {
              if (window.confirm('Are you sure you want to submit the test?')) {
                void submitExam();
              }
            }}
            disabled={submitting}
          >
            {submitting ? 'Submitting...' : 'Finish & Submit Test'}
          </button>
        </aside>
      </div>
    </main>
  );
}
