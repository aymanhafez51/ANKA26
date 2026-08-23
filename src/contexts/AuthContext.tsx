'use client';

import type { User, Role } from '@/types';
import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { useRouter } from 'next/navigation';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (userData: User) => void;
  logout: () => void;
  setUserRole: (role: Role) => void; 
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    setIsLoading(true);
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      if (firebaseUser) {
        try {
          const userDocRef = doc(db, 'users', firebaseUser.uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
            const userDataFromFirestore = userDocSnap.data();
            let createdAtISO = new Date().toISOString();
            if (userDataFromFirestore.createdAt instanceof Timestamp) {
              createdAtISO = userDataFromFirestore.createdAt.toDate().toISOString();
            } else if (typeof userDataFromFirestore.createdAt === 'string') {
              createdAtISO = userDataFromFirestore.createdAt;
            }

            const appUser: User = {
              id: firebaseUser.uid,
              name: userDataFromFirestore.name || firebaseUser.displayName || 'N/A',
              email: firebaseUser.email!,
              role: userDataFromFirestore.role || 'Agent',
              companyId: userDataFromFirestore.companyId || null,
              status: userDataFromFirestore.status || 'Active',
              workgroup: userDataFromFirestore.workgroup || null,
              location: userDataFromFirestore.location || null,
              avatar: userDataFromFirestore.avatar || firebaseUser.photoURL || `https://placehold.co/100x100?text=${(userDataFromFirestore.name || 'U').charAt(0)}`,
              createdAt: createdAtISO,
            };
            setUser(appUser);
            localStorage.setItem('anka-user-role', appUser.role);
          } else {
            console.warn('No Firestore profile found for UID:', firebaseUser.uid);
            setUser(null);
            localStorage.removeItem('anka-user-role');
            await signOut(auth);
          }
        } catch (error) {
          console.error("Error fetching user profile:", error);
          setUser(null);
          localStorage.removeItem('anka-user-role');
          await signOut(auth);
        }
      } else {
        setUser(null);
        localStorage.removeItem('anka-user-role');
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = (userData: User) => {
    setUser(userData);
    localStorage.setItem('anka-user-role', userData.role);
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };
  
  const setUserRole = (role: Role) => {
    if (user) {
      const updatedUser = { ...user, role };
      setUser(updatedUser);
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
