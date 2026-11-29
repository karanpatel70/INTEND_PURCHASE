import { useEffect, useRef, useState } from 'react';

// The official "Sign in with Google" button (Google Identity Services).
// Google calls onCredential(idToken); the backend checks the token and the @iitrpr.ac.in domain.
let script;
function loadGoogle() {
  script ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = resolve;
    s.onerror = () => { script = null; reject(new Error('Could not load Google sign-in. Check the internet connection.')); };
    document.head.appendChild(s);
  });
  return script;
}

export default function GoogleButton({ clientId, domain, onCredential, onError }) {
  const box = useRef(null);
  const [ready, setReady] = useState(false);
  const handler = useRef(onCredential);
  handler.current = onCredential;

  useEffect(() => {
    let gone = false;
    loadGoogle().then(() => {
      if (gone || !box.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        hd: domain, // shows only college accounts in Google's chooser (the backend checks it too)
        callback: (r) => handler.current(r.credential),
      });
      window.google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', text: 'signin_with', width: 300 });
      setReady(true);
    }).catch((e) => onError && onError(e.message));
    return () => { gone = true; };
  }, [clientId, domain]);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', minHeight: 44 }}>
      <div ref={box} />
      {!ready && <span className="spinner" aria-label="Loading Google sign-in" />}
    </div>
  );
}
