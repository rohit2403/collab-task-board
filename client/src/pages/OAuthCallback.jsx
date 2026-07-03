import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// Landing route after the provider redirect. Tokens (or an error) arrive in the
// URL hash: #accessToken=...&refreshToken=...  or  #error=...
export default function OAuthCallback() {
  const { completeOAuth } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const params = new URLSearchParams(window.location.hash.slice(1));
    const err = params.get('error');
    const accessToken = params.get('accessToken');
    const refreshToken = params.get('refreshToken');

    // Clear the hash so tokens don't linger in the address bar / history.
    window.history.replaceState(null, '', window.location.pathname);

    if (err) {
      setError(err);
      return;
    }
    if (!accessToken || !refreshToken) {
      setError('Missing tokens in callback');
      return;
    }

    completeOAuth({ accessToken, refreshToken })
      .then(() => navigate('/', { replace: true }))
      .catch(() => setError('Failed to complete sign-in'));
  }, [completeOAuth, navigate]);

  return (
    <div className="center">
      {error ? (
        <div>
          <p className="error">Sign-in failed: {error}</p>
          <a className="link" href="/login">Back to login</a>
        </div>
      ) : (
        'Completing sign-in…'
      )}
    </div>
  );
}
