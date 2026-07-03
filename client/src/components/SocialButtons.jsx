import { useEffect, useState } from 'react';
import { api, API_URL } from '../api/client.js';

const LABELS = {
  google: 'Continue with Google',
  github: 'Continue with GitHub',
};

// Shows a social-login button for each provider the server has configured.
export default function SocialButtons() {
  const [providers, setProviders] = useState([]);

  useEffect(() => {
    api
      .get('/auth/providers')
      .then((res) => setProviders(res.data.providers))
      .catch(() => setProviders([]));
  }, []);

  if (providers.length === 0) return null;

  return (
    <div className="social">
      <div className="divider"><span>or</span></div>
      {providers.map((p) => (
        <a key={p} className="btn social-btn" href={`${API_URL}/api/auth/oauth/${p}`}>
          {LABELS[p] ?? `Continue with ${p}`}
        </a>
      ))}
    </div>
  );
}
