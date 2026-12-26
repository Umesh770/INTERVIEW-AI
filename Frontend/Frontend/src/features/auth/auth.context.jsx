import { createContext, useEffect, useState } from "react";
import { getMe, refresh } from "./services/auth.api";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const initializeAuth = async () => {
      try {
        // First, try the existing access token.
        const data = await getMe();

        if (active) setUser(data.user);
      } catch (error) {
        if (error.response?.status === 401) {
          try {
            // If access token is invalid, try the refresh token.
            await refresh();

            const data = await getMe();

            if (active) setUser(data.user);
          } catch {
            if (active) setUser(null);
          }
        } else {
          if (active) setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    initializeAuth();

    return () => {
      active = false;
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, setUser, loading, setLoading }}
    >
      {children}
    </AuthContext.Provider>
  );
};