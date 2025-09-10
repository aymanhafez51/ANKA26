
'use client';

import type { User, Role } from '@/types';
import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { auth, db } from '@/lib/firebase'; // Import Firebase
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { useRouter } from 'next/navigation'; // For potential redirects on logout

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (userData: User) => void;
  logout: () => void;
  // setUserRole might be deprecated or re-purposed if roles are strictly from Firestore
  setUserRole: (role: Role) => void; 
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// MOCK_USERS is no longer the primary source of user data for active sessions.
export const MOCK_USERS: Record<Role, User> = {} as Record<Role, User>;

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
            let createdAtISO = new Date().toISOString(); // Default
            if (userDataFromFirestore.createdAt instanceof Timestamp) {
              createdAtISO = userDataFromFirestore.createdAt.toDate().toISOString();
            } else if (typeof userDataFromFirestore.createdAt === 'string') {
              createdAtISO = userDataFromFirestore.createdAt;
            }

            const appUser: User = {
              id: firebaseUser.uid,
              name: userDataFromFirestore.name || firebaseUser.displayName || 'N/A',
              email: firebaseUser.email!,
              role: userDataFromFirestore.role || 'Agent', // Default role if not in Firestore
              status: userDataFromFirestore.status || 'Active',
              workgroup: userDataFromFirestore.workgroup || null,
              location: userDataFromFirestore.location || null,
              avatar: userDataFromFirestore.avatar || firebaseUser.photoURL,
              createdAt: createdAtISO,
            };
            setUser(appUser);
            localStorage.setItem('anka-user-role', appUser.role); // Keep for potential quick UI updates
          } else {
            // User authenticated with Firebase but no Firestore profile.
            // This could be an error state, or you might want to create a default profile here.
            // For now, treat as not fully logged in to the app.
            console.warn('User authenticated with Firebase but no Firestore profile found for UID:', firebaseUser.uid);
            setUser(null);
            localStorage.removeItem('anka-user-role');
            await signOut(auth); // Sign out from Firebase as well
          }
        } catch (error) {
          console.error("Error fetching user profile from Firestore:", error);
          setUser(null);
          localStorage.removeItem('anka-user-role');
          await signOut(auth); // Sign out from Firebase
        }
      } else {
        setUser(null);
        localStorage.removeItem('anka-user-role');
      }
      setIsLoading(false);
    });

    // Cleanup subscription on unmount
    return () => unsubscribe();
  }, []);

  const login = (userData: User) => {
    // This function is now primarily called *after* Firebase login is successful
    // and user data has been fetched from Firestore.
    setUser(userData);
    localStorage.setItem('anka-user-role', userData.role);
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await signOut(auth); // Sign out from Firebase
      // onAuthStateChanged will handle setting user to null and clearing localStorage
    } catch (error) {
      console.error('Error signing out:', error);
    } finally {
      // setUser(null) and localStorage.removeItem are handled by onAuthStateChanged
      // router.push('/login'); // Optionally redirect
      // setIsLoading(false); // onAuthStateChanged will set loading to false
    }
  };
  
  const setUserRole = (role: Role) => {
    // This function's utility changes. It might be used for demo purposes to switch
    // view if MOCK_USERS were populated, but for actual role changes,
    // Firestore should be updated, and then the user state would refresh.
    // For now, if user is logged in, update their role in context (won't persist to DB).
    if (user) {
      const updatedUser = { ...user, role };
      setUser(updatedUser);
      localStorage.setItem('anka-user-role', role);
      console.warn(`User role in context changed to "${role}". This does not save to the database.`);
    } else {
      console.warn(`No user logged in. Cannot set role to "${role}".`);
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
  }), [user, isAuthenticated, isLoading]); // Removed setUserRole from dependencies as its internal logic doesn't change these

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
