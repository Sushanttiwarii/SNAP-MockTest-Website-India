
import React, { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import {
  ShieldCheck, LogOut, RefreshCw, Search,
  Users, FileText, CheckCircle, XCircle, Clock
} from 'lucide-react';

type Attempt = {
  id: string;
  student_name: string;
  student_email: string;
  question_ids: string[];
  answers: { question_id: string; selected_option: number | null }[];
  score: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  section_scores: Record<string, number>;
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
  explanation: string;
};

export default function Admin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [selected, setSelected] = useState<Attempt | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [search, setSearch] = useState('');

  async function verifyAdmin() {
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();

    if (!sessionData.session) {
      setLoggedIn(false);
      setLoading(false);
      return;
    }

    const { data, error: verifyError } =
      await supabase.rpc('is_snap_admin');

    if (verifyError || data !== true) {
      await supabase.auth.signOut();
      setError('Access denied. This account is not an admin.');
      setLoggedIn(false);
      setLoading(false);
      return;
    }

    setLoggedIn(true);
    await loadAttempts();
    setLoading(false);
  }

  async function loadAttempts() {
    if (!supabase) return;

    setBusy(true);

    const { data, error: queryError } = await supabase
      .from('attempts')
      .select('*')
      .order('created_at', { ascending: false });

    if (queryError) {
      setError(queryError.message);
    } else {
      setAttempts((data || []) as Attempt[]);
      setError('');
    }

    setBusy(false);
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;

    setBusy(true);
    setError('');

    const { error: loginError } =
      await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });

    if (loginError) {
      setError(loginError.message);
      setBusy(false);
      return;
    }

    await verifyAdmin();
    setBusy(false);
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut();
    setLoggedIn(false);
    setSelected(null);
    setQuestions([]);
  }

  async function openAttempt(attempt: Attempt) {
    if (!supabase) return;

    setSelected(attempt);
    setQuestions([]);
    setError('');

    const ids = attempt.question_ids || [];

    if (!ids.length) return;

    const { data, error: questionError } = await supabase
      .from('questions')
      .select('id, section, prompt, options, correct_option, explanation')
      .in('id', ids);

    if (questionError) {
      setError(questionError.message);
      return;
    }

    const ordered = ids
      .map(id => (data || []).find(q => q.id === id))
      .filter(Boolean) as Question[];

    setQuestions(ordered);
  }

  function exportCSV() {
    const headers = [
      'Student Name', 'Email', 'Score',
      'Correct', 'Incorrect', 'Unanswered',
      'Status', 'Submitted At'
    ];

    const rows = attempts.map(a => [
      a.student_name,
      a.student_email,
      a.score,
      a.correct_count,
      a.incorrect_count,
      a.unanswered_count,
      a.status,
      a.submitted_at || ''
    ]);

    const csv = [headers, ...rows]
      .map(row =>
        row.map(value =>
          `"${String(value ?? '').replace(/"/g, '""')}"`
        ).join(',')
      )
      .join('\n');

    const blob = new Blob([csv], {
      type: 'text/csv;charset=utf-8;'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'snap-student-results.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    void verifyAdmin();
  }, []);

  const filtered = attempts.filter(a =>
    `${a.student_name} ${a.student_email}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  if (loading) {
    return <main className="admin-page">Checking admin access...</main>;
  }

  if (!loggedIn) {
    return (
      <main className="admin-page">
        <div className="admin-login panel">
          <div className="admin-logo"><ShieldCheck size={30} /></div>
          <div className="eyebrow">SNAP MOCK TEST</div>
          <h2>Admin Login</h2>
          <p className="muted">Sign in with your authorised admin account.</p>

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

            <button className="primary-btn full" disabled={busy}>
              {busy ? 'Verifying...' : 'Secure Admin Login'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const average = attempts.length
    ? attempts.reduce((sum, a) => sum + Number(a.score || 0), 0) / attempts.length
    : 0;

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <div className="eyebrow">SNAP MOCK TEST</div>
          <h1>Admin Dashboard</h1>
          <p className="muted">Student performance and test management</p>
        </div>

        <div className="admin-actions">
          <button className="secondary-btn" onClick={() => void loadAttempts()}>
            <RefreshCw size={16} /> Refresh
          </button>
          <button className="secondary-btn" onClick={logout}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </header>

      {error && <p className="error">{error}</p>}

      <section className="admin-cards">
        <div><Users /><b>{attempts.length}</b><small>Total Attempts</small></div>
        <div><FileText /><b>{attempts.filter(a => a.status === 'submitted').length}</b><small>Submitted</small></div>
        <div><CheckCircle /><b>{attempts.reduce((s, a) => s + (a.correct_count || 0), 0)}</b><small>Correct Answers</small></div>
        <div><Clock /><b>{average.toFixed(2)}</b><small>Average Score</small></div>
      </section>

      <section className="admin-table-panel panel">
        <div className="admin-title">
          <div>
            <h2>Student Attempts</h2>
            <p className="muted">{filtered.length} records found</p>
          </div>
          <button className="primary-btn" onClick={exportCSV}>
            Export CSV
          </button>
        </div>

        <div className="admin-search">
          <Search size={18} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search student name or email..."
          />
        </div>

        {busy && <p className="muted">Loading attempts...</p>}

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Score</th>
                <th>Correct</th>
                <th>Wrong</th>
                <th>Unanswered</th>
                <th>Status</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(a => (
                <tr key={a.id}>
                  <td>
                    <b>{a.student_name}</b>
                    <small className="admin-email">{a.student_email}</small>
                  </td>
                  <td>{Number(a.score || 0).toFixed(2)}</td>
                  <td>{a.correct_count}</td>
                  <td>{a.incorrect_count}</td>
                  <td>{a.unanswered_count}</td>
                  <td>{a.status}</td>
                  <td>
                    <button
                      className="secondary-btn"
                      onClick={() => void openAttempt(a)}
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr><td colSpan={7}>No attempts found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <section className="panel admin-detail">
          <div className="admin-title">
            <div>
              <div className="eyebrow">ATTEMPT ANALYSIS</div>
              <h2>{selected.student_name}</h2>
              <p className="muted">{selected.student_email}</p>
            </div>
            <button className="secondary-btn" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>

          <div className="admin-summary">
            <span>Score: <b>{Number(selected.score).toFixed(2)}</b></span>
            <span>Correct: <b>{selected.correct_count}</b></span>
            <span>Wrong: <b>{selected.incorrect_count}</b></span>
            <span>Unanswered: <b>{selected.unanswered_count}</b></span>
          </div>

          {questions.length === 0 ? (
            <p className="muted">Loading question analysis...</p>
          ) : questions.map((q, index) => {
            const answer = (selected.answers || []).find(
              a => a.question_id === q.id
            );
            const chosen = answer?.selected_option ?? null;
            const correct = chosen === q.correct_option;

            return (
              <article className="admin-question" key={q.id}>
                <div className="admin-question-meta">
                  <b>Question {index + 1}</b>
                  <span>{q.section}</span>
                  {chosen === null ? (
                    <span className="unanswered-label">Unanswered</span>
                  ) : correct ? (
                    <span className="correct-label"><CheckCircle size={14}/> Correct</span>
                  ) : (
                    <span className="wrong-label"><XCircle size={14}/> Incorrect</span>
                  )}
                </div>

                <h3>{q.prompt}</h3>

                <div className="admin-options">
                  {q.options.map((option, i) => (
                    <div
                      key={i}
                      className={[
                        'admin-option',
                        i === q.correct_option ? 'answer-correct' : '',
                        i === chosen && !correct ? 'answer-wrong' : ''
                      ].join(' ')}
                    >
                      <b>{String.fromCharCode(65 + i)}.</b> {option}
                      {i === q.correct_option && ' — Correct answer'}
                      {i === chosen && ' — Student selected'}
                    </div>
                  ))}
                </div>

                {q.explanation && (
                  <p className="admin-explanation">
                    <b>Explanation:</b> {q.explanation}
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
