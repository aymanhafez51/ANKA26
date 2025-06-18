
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

// Mock user data for different roles
// Export MOCK_USERS so it can be used on the login page
export const MOCK_USERS: Record<Role, User> = {
  Agent: { id: 'agent-001', name: 'Alex Agent', email: 'agent@anka.com', role: 'Agent', status: 'Active', createdAt: new Date().toISOString(), avatar: 'https://placehold.co/100x100.png' },
  Supervisor: { id: 'supervisor-001', name: 'Sam Supervisor', email: 'supervisor@anka.com', role: 'Supervisor', status: 'Active', createdAt: new Date().toISOString(), avatar: 'https://placehold.co/100x100.png' },
  Admin: { id: 'admin-001', name: 'Adam Admin', email: 'admin@anka.com', role: 'Admin', status: 'Active', createdAt: new Date().toISOString(), avatar: 'https://placehold.co/100x100.png' },
  Owner: { id: 'owner-001', name: 'Olivia Owner', email: 'owner@anka.com', role: 'Owner', status: 'Active', createdAt: new Date().toISOString(), avatar: 'https://placehold.co/100x100.png' },
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate loading user from storage or API
    // For demo, default to null until login, or load from localStorage if role was switched
    const storedRole = localStorage.getItem('anka-user-role') as Role | null;
    if (storedRole && MOCK_USERS[storedRole]) {
        setUser(MOCK_USERS[storedRole]);
    }
    // If no stored role, user remains null, requiring login.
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
    if (MOCK_USERS[role]) {
      setUser(MOCK_USERS[role]);
      localStorage.setItem('anka-user-role', role);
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

