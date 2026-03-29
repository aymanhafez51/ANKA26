
'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { APP_NAME } from '@/config/site';
import { Loader2, Lock, Mail, Sparkles } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { auth, db } from '@/lib/firebase';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import type { User } from '@/types';
import { useMouseParallax } from '@/hooks/use-mouse-parallax';
import { useIsMobile } from '@/hooks/use-mobile';

const loginFormSchema = z.object({
  email: z.string().email('Invalid email address').min(1, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

/**
 * WaveBackground component that creates flowing ribbons of lines with random spacing.
 */
const WaveBackground = () => {
  const lineCount = 12;
  const colors = ["#ec4899", "#a855f7"]; // Pink and Purple

  // Pre-calculate line properties for visual variety and deterministic rendering after mount
  // This ensures random spacing between lines without them being too close.
  const lineProps = React.useMemo(() => 
    Array.from({ length: lineCount }).map((_, i) => ({
      id: i,
      // Larger multiplier (25) + random jitter (20) creates significant "random" spacing
      yOffset: i * 25 + Math.random() * 30, 
      duration: 12 + Math.random() * 15,
      delay: Math.random() * 5,
      opacity: 0.15 + Math.random() * 0.35,
      strokeWidth: 0.4 + Math.random() * 0.6
    })), []);

  return (
    <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none opacity-40">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 150, repeat: Infinity, ease: "linear" }}
        className="absolute inset-[-150%] flex items-center justify-center"
      >
        <div className="relative w-full h-full flex items-center justify-center">
          {/* Main Wave Ribbon */}
          <div className="absolute w-[200%] h-[600px]">
            <svg viewBox="0 0 1440 400" preserveAspectRatio="none" className="w-full h-full">
              <defs>
                <linearGradient id="waveGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={colors[0]} />
                  <stop offset="100%" stopColor={colors[1]} />
                </linearGradient>
              </defs>
              {lineProps.map((line) => (
                <motion.path
                  key={`wave-1-${line.id}`}
                  d={`M0,200 C320,${200 + line.yOffset} 480,${100 - line.yOffset} 640,200 C800,300 960,${200 - line.yOffset} 1440,200`}
                  stroke="url(#waveGradient)"
                  strokeWidth={line.strokeWidth}
                  fill="none"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ 
                    pathLength: 1, 
                    opacity: line.opacity,
                    d: [
                      `M0,200 C320,${200 + line.yOffset} 480,${100 - line.yOffset} 640,200 C800,300 960,${200 - line.yOffset} 1440,200`,
                      `M0,200 C320,${100 - line.yOffset} 480,${300 + line.yOffset} 640,200 C800,100 960,${300 + line.yOffset} 1440,200`,
                      `M0,200 C320,${200 + line.yOffset} 480,${100 - line.yOffset} 640,200 C800,300 960,${200 - line.yOffset} 1440,200`,
                    ]
                  }}
                  transition={{ 
                    duration: line.duration, 
                    repeat: Infinity, 
                    ease: "easeInOut",
                    delay: line.delay
                  }}
                />
              ))}
            </svg>
          </div>

          {/* Cross Wave Ribbon */}
          <div className="absolute w-[200%] h-[600px] rotate-90">
            <svg viewBox="0 0 1440 400" preserveAspectRatio="none" className="w-full h-full opacity-60">
              {lineProps.map((line) => (
                <motion.path
                  key={`wave-2-${line.id}`}
                  d={`M0,200 C320,${150 + line.yOffset} 480,${250 - line.yOffset} 640,200 C800,150 960,${250 + line.yOffset} 1440,200`}
                  stroke="url(#waveGradient)"
                  strokeWidth={line.strokeWidth}
                  fill="none"
                  animate={{ 
                    d: [
                      `M0,200 C320,${150 + line.yOffset} 480,${250 - line.yOffset} 640,200 C800,150 960,${250 + line.yOffset} 1440,200`,
                      `M0,200 C320,${250 - line.yOffset} 480,${150 + line.yOffset} 640,200 C800,250 960,${150 - line.yOffset} 1440,200`,
                      `M0,200 C320,${150 + line.yOffset} 480,${250 - line.yOffset} 640,200 C800,150 960,${250 + line.yOffset} 1440,200`,
                    ]
                  }}
                  transition={{ 
                    duration: line.duration * 1.2, 
                    repeat: Infinity, 
                    ease: "easeInOut",
                    delay: line.delay * 0.5
                  }}
                />
              ))}
            </svg>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default function LoginPage() {
  const router = useRouter();
  const { login: contextLogin } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const isMobile = useIsMobile();
  
  // Hydration guard to avoid server/client mismatch
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Custom hook for mouse tracking effects
  const { rotateX, rotateY, translateX, translateY } = useMouseParallax();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    try {
      const userCredential = await signInWithEmailAndPassword(auth, data.email, data.password);
      const firebaseUser = userCredential.user;

      if (firebaseUser) {
        const userDocRef = doc(db, 'users', firebaseUser.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          const userDataFromFirestore = userDocSnap.data();
          
          if (userDataFromFirestore.status === 'Inactive') {
            throw new Error('User account is inactive.');
          }

          const appUser: User = {
            id: firebaseUser.uid,
            name: userDataFromFirestore.name,
            email: firebaseUser.email!,
            role: userDataFromFirestore.role,
            status: userDataFromFirestore.status,
            avatar: userDataFromFirestore.avatar,
            workgroup: userDataFromFirestore.workgroup || null,
            location: userDataFromFirestore.location || null,
            createdAt: userDataFromFirestore.createdAt instanceof Timestamp ? userDataFromFirestore.createdAt.toDate().toISOString() : userDataFromFirestore.createdAt,
          };
          contextLogin(appUser);
          toast({
            title: 'Login Successful',
            description: `Welcome back, ${appUser.name}!`,
          });
          router.push('/app');
        } else {
          throw new Error('User profile not found in database.');
        }
      }
    } catch (error: any) {
      console.error('Login error:', error);
      let errorMessage = 'Failed to log in. Please check your credentials.';
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        errorMessage = 'Invalid email or password.';
      } else if (error.message === 'User profile not found in database.') {
        errorMessage = 'Your user profile is missing. Please contact support.';
      } else if (error.message === 'User account is inactive.') {
        errorMessage = 'Your account is inactive. Please contact an administrator.';
      }
      toast({
        title: 'Login Failed',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#020202] flex items-center justify-center p-4">
      {/* Wave Background Lines - Only render on client to avoid hydration mismatch */}
      {isMounted && !isMobile && <WaveBackground />}

      {/* Premium Background Effects - Only render on client */}
      {isMounted && !isMobile && (
        <div className="absolute inset-0 z-0 pointer-events-none">
          <motion.div 
            style={{ x: translateX, y: translateY }}
            className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/10 blur-[120px]"
          />
          <motion.div 
            style={{ x: translateY, y: translateX }}
            className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-accent/10 blur-[120px]"
          />
          {/* Subtle grid pattern */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808008_1px,transparent_1px),linear-gradient(to_bottom,#80808008_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]" />
        </div>
      )}

      {/* Main Content Wrapper */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        style={isMounted && !isMobile ? { rotateX, rotateY, perspective: 1000 } : {}}
        className="z-10 w-full max-w-md"
      >
        <Card className="relative border-white/10 bg-black/40 backdrop-blur-2xl shadow-[0_0_50px_-12px_rgba(0,0,0,0.5)] overflow-hidden group">
          {/* Light reflection effect */}
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-transparent via-white/[0.03] to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000 ease-in-out" />
          
          <CardHeader className="space-y-2 text-center pb-8 pt-10">
            <motion.div 
              initial={{ rotate: -10, scale: 0.8 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
              className="flex justify-center mb-6"
            >
              <div className="p-4 rounded-2xl bg-gradient-to-br from-primary/20 to-accent/20 border border-white/10 backdrop-blur-sm shadow-inner">
                <Sparkles className="h-8 w-8 text-primary shadow-primary/50" />
              </div>
            </motion.div>
            <CardTitle className="text-3xl font-bold tracking-tight text-white drop-shadow-sm">{APP_NAME}</CardTitle>
            <CardDescription className="text-zinc-400 text-base">
              Securely access your workflow management system.
            </CardDescription>
          </CardHeader>

          <CardContent className="px-8">
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-zinc-400 text-xs font-semibold uppercase tracking-widest pl-1">Email Address</Label>
                <div className="relative group/input">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500 group-focus-within/input:text-primary transition-colors" />
                  <Input
                    id="email"
                    type="email"
                    {...form.register('email')}
                    className="bg-white/[0.03] border-white/10 text-white pl-10 h-12 focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all placeholder:text-zinc-600"
                    placeholder="john@example.com"
                    disabled={isLoading}
                  />
                </div>
                {form.formState.errors.email && (
                  <p className="text-[11px] text-red-400 mt-1.5 pl-1 font-medium">{form.formState.errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-zinc-400 text-xs font-semibold uppercase tracking-widest pl-1">Password</Label>
                <div className="relative group/input">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500 group-focus-within/input:text-primary transition-colors" />
                  <Input
                    id="password"
                    type="password"
                    {...form.register('password')}
                    className="bg-white/[0.03] border-white/10 text-white pl-10 h-12 focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all placeholder:text-zinc-600"
                    placeholder="••••••••"
                    disabled={isLoading}
                  />
                </div>
                {form.formState.errors.password && (
                  <p className="text-[11px] text-red-400 mt-1.5 pl-1 font-medium">{form.formState.errors.password.message}</p>
                )}
              </div>

              <motion.div
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
              >
                <Button 
                  type="submit" 
                  className="w-full h-12 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl shadow-[0_0_20px_-5px_rgba(var(--primary),0.4)] transition-all relative overflow-hidden" 
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <span className="flex items-center gap-2">
                      Authentication <Sparkles className="h-4 w-4" />
                    </span>
                  )}
                </Button>
              </motion.div>
            </form>
          </CardContent>
          
          <div className="px-8 pb-10 pt-6">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-white/[0.05]" />
              </div>
              <div className="relative flex justify-center text-[10px] uppercase tracking-[0.2em] font-bold">
                <span className="bg-transparent px-3 text-zinc-600">Enterprise Security</span>
              </div>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
