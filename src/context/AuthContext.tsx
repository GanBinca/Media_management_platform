import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  clearSession,
  getCurrentUser,
  loginDemoAccount,
  loginWithPassword,
  registerWithPassword,
  updateCurrentUserProfile,
  type AuthUser
} from '../auth/authStorage';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  loginDemo: () => Promise<AuthUser>;
  register: (name: string, email: string, password: string) => Promise<AuthUser>;
  updateProfile: (patch: Pick<AuthUser, 'name' | 'avatarUrl'>) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isActive = true;

    getCurrentUser()
      .then((currentUser) => {
        if (isActive) setUser(currentUser);
      })
      .catch((error: unknown) => {
        console.error('Failed to initialize local demo authentication.', error);
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      async login(email, password) {
        const authenticatedUser = await loginWithPassword(email, password);
        setUser(authenticatedUser);
        return authenticatedUser;
      },
      async loginDemo() {
        const demoUser = await loginDemoAccount();
        setUser(demoUser);
        return demoUser;
      },
      async register(name, email, password) {
        const registeredUser = await registerWithPassword(name, email, password);
        setUser(registeredUser);
        return registeredUser;
      },
      async updateProfile(patch) {
        const updatedUser = await updateCurrentUserProfile(patch);
        setUser(updatedUser);
        return updatedUser;
      },
      logout() {
        clearSession();
        setUser(null);
      }
    }),
    [isLoading, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
