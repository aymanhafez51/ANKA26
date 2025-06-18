
'use client';

import type { User, Role } from '@/types';
import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (userData: User) => void;
  logout: () => void;
  setUserRole: (role: Role) => void; // For demo purposes
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Mock user data has been removed.
// This object is kept for type consistency but will be empty.
export const MOCK_USERS: Record<Role, User> = {} as Record<Role, User>;

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate loading user from storage or API
    // For demo, default to null until login, or load from localStorage if role was switched
    const storedRole = localStorage.getItem('anka-user-role') as Role | null;
    if (storedRole && MOCK_USERS[storedRole]) { // MOCK_USERS[storedRole] will likely be undefined now
        setUser(MOCK_USERS[storedRole]);
    } else {
        setUser(null); // Ensure user is null if no valid stored role or MOCK_USERS entry
    }
    setIsLoading(false);
  }, []);

  const login = (userData: User) => {
    setUser(userData);
    localStorage.setItem('anka-user-role', userData.role);
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('anka-user-role');
    // In a real app, you might want to redirect to /login here as well,
    // or ensure AppShell handles it.
  };
  
  const setUserRole = (role: Role) => {
    // This function will effectively do nothing if MOCK_USERS is empty,
    // or could be updated to fetch a real user by role.
    if (MOCK_USERS[role]) {
      setUser(MOCK_USERS[role]);
      localStorage.setItem('anka-user-role', role);
    } else {
      // Handle case where mock user for role doesn't exist (e.g., log a warning or set user to null)
      console.warn(`Mock user for role "${role}" not found. User not changed.`);
      // setUser(null); // Optionally clear user if the role switch fails
    }
  };

  const isAuthenticated = !!user;

  const contextValue = useMemo(() => ({
    user,
    isAuthenticated,
    isLoading,
    login,
    logout,
    setUserRole,
  }), [user, isAuthenticated, isLoading]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
