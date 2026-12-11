
import React, { useState } from 'react';
import { Link, useNavigate, Routes, Route } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { supabase } from './lib/supabase';
import Admin from './Admin';
import Exam from './Exam';
import Result from './Result';

function Start() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showWelcome, setShowWelcome] = useState(false);
  const nav = useNavigate();

  async function createAttempt() {
    setError('');

    if (!supabase) {
      setError('Supabase is not configured. Check your environment variables.');
      return;
    }

    setBusy(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'start_mock_attempt',
        {
          p_student_name: name.trim(),
          p_student_email: email.trim().toLowerCase()
        }
      );

      if (rpcError) throw rpcError;

      const row = Array.isArray(data) ? data[0] : data;

      if (!row?.attempt_id || !Array.isArray(row?.questions) || row.questions.length !== 60) {
        throw new Error('Could not create a complete 60-question test. Please try again.');
      }

      sessionStorage.setItem(
        'snap_attempt_' + row.attempt_id,
        JSON.stringify(row.questions)
      );
      sessionStorage.setItem(
        'snap_started_' + row.attempt_id,
        String(Date.now())
      );
      sessionStorage.removeItem('snap_answers_' + row.attempt_id);
      sessionStorage.removeItem('snap_result_' + row.attempt_id);

      nav('/exam/' + row.attempt_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function begin(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!name.trim() || !email.trim()) {
      setError('Please enter your name and email.');
      return;
    }

    if (name.trim().length < 2) {
      setError('Please enter a valid full name.');
      return;
    }

    if (email.trim().toLowerCase() === 'sushantpandit011@gmail.com') {
      setShowWelcome(true);
      return;
    }

    void createAttempt();
  }

  return (
    <main className="narrow">
      <Link to="/" className="back">← Back to home</Link>

      {showWelcome ? (
        <div className="panel welcome-panel">
          <div className="welcome-heart">♥</div>
          <div className="eyebrow">A SPECIAL MESSAGE FOR YOU</div>
          <h1>Welcome, Madam! ❤️</h1>
          <h3>A Special Place, Just for You.</h3>
          <p>
            Your dedication, wisdom and kindness inspire those around you.
            May every new day bring you happiness, success and countless
            reasons to smile.
          </p>
          <p className="welcome-signature">With sincere respect and warm wishes ✨</p>
          {error && <p className="error">{error}</p>}
          <button className="primary-btn full" disabled={busy} onClick={() => void createAttempt()}>
            {busy ? 'Preparing your test…' : 'Continue to Mock Test →'}
          </button>
        </div>
      ) : (
        <div className="panel">
          <div className="eyebrow">BEFORE YOU BEGIN</div>
          <h2>Enter your details</h2>
          <p className="muted">
            Your details help identify your result and retake history. No account is needed.
          </p>

          <form onSubmit={begin} className="form">
            <label>
              Full name
              <input
                required
                minLength={2}
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Enter your name"
              />
            </label>

            <label>
              Email address
              <input
                required
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>

            <div className="rules">
              <b>Test rules</b>
              <p>+1 correct · −0.25 incorrect · 0 unanswered</p>
              <p>60 minutes · 60 questions · automatic submission</p>
              <p>Do not refresh or close the test tab while attempting.</p>
            </div>

            {error && <p className="error">{error}</p>}

            <button disabled={busy} className="primary-btn full" type="submit">
              {busy ? 'Preparing...' : 'Continue to instructions'}
              <ArrowRight size={18} />
            </button>
          </form>
        </div>
      )}

      <p className="home-admin-link">
        <Link to="/admin">Admin access</Link>
      </p>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Start />} />
      <Route path="/exam/:id" element={<Exam />} />
      <Route path="/result/:id" element={<Result />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="*" element={
        <main className="narrow">
          <div className="panel">
            <h2>Page not found</h2>
            <Link className="primary-btn" to="/">Go to Home</Link>
          </div>
        </main>
      } />
    </Routes>
  );
}
