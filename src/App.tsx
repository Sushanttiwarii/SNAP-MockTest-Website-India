
import React, { useState } from 'react';
import {
  Link,
  useNavigate,
  Routes,
  Route
} from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { supabase } from './lib/supabase';
import Admin from './Admin';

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
      setError('Supabase is not configured yet.');
      return;
    }

    setBusy(true);

    try {
      const { data, error } = await supabase.rpc(
        'start_mock_attempt',
        {
          p_student_name: name.trim(),
          p_student_email: email.trim().toLowerCase()
        }
      );

      if (error) {
        setError(error.message);
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;

      if (!row?.attempt_id || !row?.questions) {
        setError('Could not create an attempt. Please try again.');
        return;
      }

      sessionStorage.setItem(
        'snap_attempt_' + row.attempt_id,
        JSON.stringify(row.questions)
      );

      nav('/exam/' + row.attempt_id);
    } catch {
      setError('Something went wrong. Please try again.');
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

    if (
      email.trim().toLowerCase() ===
      'sushantpandit011@gmail.com'
    ) {
      setShowWelcome(true);
      return;
    }

    void createAttempt();
  }

  return (
    <main className="narrow">
      <Link to="/" className="back">
        ← Back to home
      </Link>

      {showWelcome ? (
        <div className="panel welcome-panel">
          <div className="welcome-heart">♥</div>

          <div className="eyebrow">
            A SPECIAL MESSAGE FOR YOU
          </div>

          <h1>Welcome, Madam! ❤️</h1>

          <h3>A Special Place, Just for You.</h3>

          <p>
            Your dedication, wisdom and kindness inspire
            those around you. May every new day bring you
            happiness, success and countless reasons to smile.
          </p>

          <p className="welcome-signature">
            With sincere respect and warm wishes ✨
          </p>

          {error && <p className="error">{error}</p>}

          <button
            className="primary-btn full"
            disabled={busy}
            onClick={() => void createAttempt()}
          >
            {busy
              ? 'Preparing your test…'
              : 'Continue to Mock Test →'}
          </button>
        </div>
      ) : (
        <div className="panel">
          <div className="eyebrow">BEFORE YOU BEGIN</div>

          <h2>Enter your details</h2>

          <p className="muted">
            Your details help identify your result and retake history.
            No account is needed.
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
              <p>
                Do not refresh or close the test tab while attempting.
              </p>
            </div>

            {error && <p className="error">{error}</p>}

            <button
              disabled={busy}
              className="primary-btn full"
              type="submit"
            >
              {busy
                ? 'Preparing...'
                : 'Continue to instructions'}
              <ArrowRight size={18} />
            </button>
          </form>
        </div>
      )}
    </main>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Start />} />
      <Route path="/admin" element={<Admin />} />
    </Routes>
  );
}

export default App;
