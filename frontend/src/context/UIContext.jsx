import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Icon from '../components/ui/Icon.jsx';
import { onBusyChange } from '../api/busy.js';

// One toast and one "please wait" overlay for the whole app.
//   const { toast } = useUI();  toast('Saved')  /  toast('Something failed', 'error')
// The overlay shows by itself while a request that changes something (or a file download) is running.
const UI = createContext({ toast: () => {} });
export const useUI = () => useContext(UI);

export function UIProvider({ children }) {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  const toast = useCallback((text, kind = 'ok') => {
    clearTimeout(timer.current);
    setMsg({ text: String(text), kind });
    timer.current = setTimeout(() => setMsg(null), kind === 'error' ? 6000 : 3600);
  }, []);

  // show the overlay only if the wait is longer than a blink, so quick saves do not flicker
  useEffect(() => {
    let show;
    const off = onBusyChange((n) => {
      clearTimeout(show);
      if (n > 0) show = setTimeout(() => setBusy(true), 150);
      else setBusy(false);
    });
    return () => { off(); clearTimeout(show); };
  }, []);

  // any action that failed and was not handled on its page still tells the user
  useEffect(() => {
    const onFail = (e) => {
      const m = e.reason && e.reason.message;
      if (m) toast(m, 'error');
    };
    window.addEventListener('unhandledrejection', onFail);
    return () => window.removeEventListener('unhandledrejection', onFail);
  }, [toast]);

  return (
    <UI.Provider value={{ toast }}>
      {children}
      {busy && (
        <div className="busy" role="status" aria-live="polite">
          <div className="busybox"><span className="spinner" />Please wait…</div>
        </div>
      )}
      {msg && (
        <div className={`toast ${msg.kind === 'error' ? 'err' : ''}`} role={msg.kind === 'error' ? 'alert' : 'status'}>
          <Icon name={msg.kind === 'error' ? 'x' : 'check'} size={18} />{msg.text}
        </div>
      )}
    </UI.Provider>
  );
}
