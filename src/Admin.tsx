
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from './lib/supabase';

type Attempt = {
  id: string;
  student_name: string;
  student_email: string;
  question_ids: string[];
  answers: { question_id: string; selected_option: number | null }[] | null;
  score: number | null;
  correct_count: number | null;
  incorrect_count: number | null;
  unanswered_count: number | null;
  section_scores: Record<string, number> | null;
  status: string;
  started_at: string;
  submitted_at: string | null;
  created_at: string;
};

type Question = {
  id: string;
  section: string;
  prompt: string;
  options: string[];
  correct_option: number;
  explanation: string | null;
};

export default function Admin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Attempt | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const loadAttempts = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setBusy(true);
    setError('');

    const { data, error: queryError } = await supabase
      .from('attempts')
      .select('*')
      .order('created_at', { ascending: false });

    if (queryError) {
      setError(queryError.message);
    } else {
      setAttempts((data || []) as Attempt[]);
    }

    setBusy(false);
  }, []);

  const verifyAdmin = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured. Check your environment variables.');
      setChecking(false);
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();

    if (!sessionData.session) {
      setLoggedIn(false);
      setChecking(false);
      return;
    }

    const { data, error: adminError } = await supabase.rpc('is_snap_admin');

    if (adminError || data !== true) {
      await supabase.auth.signOut();
      setLoggedIn(false);
      setError('This account is not authorised as a SNAP administrator.');
      setChecking(false);
      return;
    }

    setLoggedIn(true);
    setChecking(false);
    await loadAttempts();
  }, [loadAttempts]);

  useEffect(() => {
    void verifyAdmin();
  }, [verifyAdmin]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setBusy(true);

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (loginError) {
      setError(loginError.message);
      setBusy(false);
      return;
    }

    const { data, error: adminError } = await supabase.rpc('is_snap_admin');

    if (adminError || data !== true) {
      await supabase.auth.signOut();
      setError('Login successful, but this user is not on the admin allowlist.');
      setBusy(false);
      return;
    }

    setLoggedIn(true);
    setPassword('');
    await loadAttempts();
    setBusy(false);
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut();
    setLoggedIn(false);
    setSelected(null);
    setQuestions([]);
  }

  async function openAttempt(attempt: Attempt) {
    setSelected(attempt);
    setQuestions([]);
    setDetailError('');

    if (!supabase) {
      setDetailError('Supabase is not configured.');
      return;
    }

    const ids = attempt.question_ids || [];

    if (ids.length === 0) {
      setDetailError('This attempt does not contain question IDs.');
      return;
    }

    setDetailLoading(true);

    const { data, error: queryError } = await supabase
      .from('questions')
      .select('id, section, prompt, options, correct_option, explanation')
      .in('id', ids);

    if (queryError) {
      setDetailError(queryError.message);
    } else {
      const fetched = (data || []) as Question[];
      const ordered = ids
        .map(questionId => fetched.find(question => question.id === questionId))
        .filter((question): question is Question => Boolean(question));

      setQuestions(ordered);

      if (ordered.length !== ids.length) {
        setDetailError('Some questions could not be loaded. Check the question bank and admin permissions.');
      }
    }

    setDetailLoading(false);
  }

  function exportCSV() {
    const headers = [
      'Student Name', 'Email', 'Score', 'Correct', 'Incorrect',
      'Unanswered', 'Status', 'Started At', 'Submitted At'
    ];

    const rows = attempts.map(a => [
      a.student_name,
      a.student_email,
      a.score ?? '',
      a.correct_count ?? '',
      a.incorrect_count ?? '',
      a.unanswered_count ?? '',
      a.status,
      a.started_at,
      a.submitted_at ?? ''
    ]);

    const escapeCSV = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;

    const csv = [headers, ...rows]
      .map(row => row.map(value => escapeCSV(value)).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'snap-mock-test-results.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const filteredAttempts = attempts.filter(attempt => {
    const term = search.toLowerCase();
    return (
      attempt.student_name.toLowerCase().includes(term) ||
      attempt.student_email.toLowerCase().includes(term)
    );
  });

  if (checking) {
    return <main className="narrow"><div className="panel">Checking admin access...</div></main>;
  }

  if (!loggedIn) {
    return (
      <main className="narrow">
        <Link to="/" className="back">← Go to Home</Link>
        <div className="panel admin-login">
          <div className="eyebrow">SNAP MOCK TEST</div>
          <h1>Administrator Login</h1>
          <p className="muted">Sign in using your authorised Supabase admin account.</p>

          <form className="form" onSubmit={login}>
            <label>
              Email address
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Admin email"
              />
            </label>

            <label>
              Password
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
              />
            </label>

            {error && <p className="error">{error}</p>}

            <button className="primary-btn full" disabled={busy} type="submit">
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <div className="eyebrow">SNAP MOCK TEST</div>
          <h1>Admin Dashboard</h1>
          <p className="muted">Manage and review student mock test attempts.</p>
        </div>

        <div className="admin-actions">
          <Link to="/" className="secondary-btn">← Home</Link>
          <button className="secondary-btn" onClick={() => void loadAttempts()} disabled={busy}>
            {busy ? 'Refreshing...' : '↻ Refresh'}
          </button>
          <button className="secondary-btn" onClick={exportCSV}>Export CSV</button>
          <button className="secondary-btn" onClick={() => void logout()}>Logout</button>
        </div>
      </header>

      {error && <p className="error">{error}</p>}

      <section className="admin-cards">
        <div className="admin-stat-card">
          <span>Total attempts</span>
          <strong>{attempts.length}</strong>
        </div>
        <div className="admin-stat-card">
          <span>Submitted</span>
          <strong>{attempts.filter(a => a.status === 'submitted').length}</strong>
        </div>
        <div className="admin-stat-card">
          <span>In progress</span>
          <strong>{attempts.filter(a => a.status === 'in_progress').length}</strong>
        </div>
        <div className="admin-stat-card">
          <span>Unique students</span>
          <strong>{new Set(attempts.map(a => a.student_email.toLowerCase())).size}</strong>
        </div>
      </section>

      <section className="panel admin-table-panel">
        <div className="admin-table-heading">
          <div>
            <h2>Student attempts</h2>
            <p className="muted">Select an attempt to inspect its answers.</p>
          </div>
          <input
            className="admin-search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name or email..."
          />
        </div>

        <div className="table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Email</th>
                <th>Score</th>
                <th>Correct</th>
                <th>Incorrect</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredAttempts.map(attempt => (
                <tr key={attempt.id}>
                  <td>{attempt.student_name}</td>
                  <td>{attempt.student_email}</td>
                  <td>{attempt.score ?? '—'}</td>
                  <td>{attempt.correct_count ?? '—'}</td>
                  <td>{attempt.incorrect_count ?? '—'}</td>
                  <td>
                    <span className={`status-pill ${attempt.status}`}>
                      {attempt.status}
                    </span>
                  </td>
                  <td>
                    <button className="table-action" onClick={() => void openAttempt(attempt)}>
                      View details
                    </button>
                  </td>
                </tr>
              ))}

              {filteredAttempts.length === 0 && (
                <tr><td colSpan={7} className="empty-table">No attempts found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <section className="panel admin-detail">
          <div className="detail-heading">
            <div>
              <div className="eyebrow">ATTEMPT ANALYSIS</div>
              <h2>{selected.student_name}</h2>
              <p className="muted">{selected.student_email}</p>
            </div>
            <button className="secondary-btn" onClick={() => setSelected(null)}>Close</button>
          </div>

          <div className="admin-summary">
            <div><span>Score</span><strong>{selected.score ?? '—'}</strong></div>
            <div><span>Correct</span><strong>{selected.correct_count ?? '—'}</strong></div>
            <div><span>Incorrect</span><strong>{selected.incorrect_count ?? '—'}</strong></div>
            <div><span>Unanswered</span><strong>{selected.unanswered_count ?? '—'}</strong></div>
          </div>

          {detailLoading && <p>Loading question analysis...</p>}
          {detailError && <p className="error">{detailError}</p>}

          {!detailLoading && questions.map((question, index) => {
            const answer = selected.answers?.find(a => a.question_id === question.id);
            const chosen = answer?.selected_option ?? null;
            const isCorrect = chosen === question.correct_option;

            return (
              <article className="admin-question" key={question.id}>
                <div className="admin-question-meta">
                  <span>Question {index + 1} · {question.section}</span>
                  {chosen === null ? (
                    <span className="unanswered-label">Unanswered</span>
                  ) : isCorrect ? (
                    <span className="correct-label">Correct</span>
                  ) : (
                    <span className="wrong-label">Incorrect</span>
                  )}
                </div>

                <h3>{question.prompt}</h3>

                <div className="admin-options">
                  {question.options.map((option, optionIndex) => {
                    const correct = optionIndex === question.correct_option;
                    const chosenOption = optionIndex === chosen;

                    return (
                      <div
                        key={optionIndex}
                        className={`admin-option ${correct ? 'answer-correct' : ''} ${chosenOption && !correct ? 'answer-wrong' : ''}`}
                      >
                        <b>{String.fromCharCode(65 + optionIndex)}.</b> {option}
                        {correct && <strong> · Correct answer</strong>}
                        {chosenOption && <strong> · Student answer</strong>}
                      </div>
                    );
                  })}
                </div>

                {question.explanation && (
                  <p className="admin-explanation">
                    <b>Explanation:</b> {question.explanation}
                  </p>
                )}
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
