import { createContext, useContext, useEffect, useState } from 'react';
import { getMe, login as apiLogin, googleLogin } from '../api/auth.js';

//Holds the logged-in user for the whole app. The token is kept in localStorage.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // on first load: if a token is saved, ask who it belongs to
  useEffect(() => {
    if (!localStorage.getItem('token')) return setLoading(false);
    getMe()
      .then(setUser)
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  async function login(userId, password) {
    const { token, user } = await apiLogin(userId, password); // throws an Error with a message if it fails
    localStorage.setItem('token', token);
    setUser(user);
    return user;
  }

  // Google sign-in: a known user is signed in; a new one gets { needsRegister, signup, email, name } back
  async function loginWithGoogle(credential) {
    const res = await googleLogin(credential);
    if (res.needsRegister) return res;
    localStorage.setItem('token', res.token);
    setUser(res.user);
    return res;
  }

  function logout() {
    localStorage.removeItem('token');
    setUser(null);
  }

    return <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
