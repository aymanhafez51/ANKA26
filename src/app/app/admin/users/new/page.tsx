
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, UserPlus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, setDoc, serverTimestamp, collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';
import { ALL_ROLES } from '@/config/site';
import type { User, Role, Company } from '@/types';
import { Switch } from '@/components/ui/switch';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const newUserFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  companyId: z.string().min(1, 'Company is required'),
  workgroup: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  role: z.enum(ALL_ROLES as [Role, ...Role[]], { required_error: 'Role is required' }),
  status: z.boolean().default(true),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  confirmPassword: z.string(),
}).refine(data => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

type NewUserFormValues = z.infer<typeof newUserFormSchema>;

export default function NewUserPage() {
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [workgroups, setWorkgroups] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);

  const isOwner = currentUser?.role === 'Owner';

  // Strictly filter roles: Only an Owner can create another Owner.
  const rolesAvailable = useMemo(() => {
    if (isOwner) return ALL_ROLES;
    return ALL_ROLES.filter(role => role !== 'Owner');
  }, [isOwner]);

  const form = useForm<NewUserFormValues>({
    resolver: zodResolver(newUserFormSchema),
    defaultValues: {
      name: '',
      email: '',
      companyId: isOwner ? '' : (currentUser?.companyId || ''),
      workgroup: '',
      location: '',
      role: 'Agent',
      status: true,
      password: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    if (!currentUser) return;

    const companyIdToFilter = isOwner ? null : currentUser.companyId;

    // Filter workgroups by company
    const wgRef = collection(db, 'workgroups');
    const wgQuery = companyIdToFilter 
      ? query(wgRef, where('companyId', '==', companyIdToFilter), orderBy('name', 'asc'))
      : query(wgRef, orderBy('name', 'asc'));

    const workgroupUnsubscribe = onSnapshot(wgQuery, (snapshot) => {
        setWorkgroups(snapshot.docs.map((doc) => doc.data().name));
      }
    );
    
    // Filter locations by company
    const locRef = collection(db, 'ticketLocations');
    const locQuery = companyIdToFilter
      ? query(locRef, where('companyId', '==', companyIdToFilter), orderBy('name', 'asc'))
      : query(locRef, orderBy('name', 'asc'));

    const locationUnsubscribe = onSnapshot(locQuery, (snapshot) => {
        setLocations(snapshot.docs.map((doc) => doc.data().name));
      }
    );

    // Fetch companies for Owner only
    let companyUnsubscribe = () => {};
    if (isOwner) {
      companyUnsubscribe = onSnapshot(query(collection(db, 'companies'), orderBy('name', 'asc')), (snapshot) => {
        setCompanies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company)));
      });
    }

    return () => {
      workgroupUnsubscribe();
      locationUnsubscribe();
      companyUnsubscribe();
    }
  }, [currentUser, isOwner]);

  const onSubmit = async (data: NewUserFormValues) => {
    setIsLoading(true);
    let secondaryApp;
    try {
      // Use a secondary Firebase app to create the user account.
      // This prevents the current session from being disrupted by the client SDK.
      const firebaseConfig = {
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      };

      const secondaryAppName = `Secondary-${Date.now()}`;
      secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
      const secondaryAuth = getAuth(secondaryApp);

      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, data.email, data.password);
      const firebaseUser = userCredential.user;

      // Immediately sign out the secondary instance to be safe
      await signOut(secondaryAuth);

      const userDocRef = doc(db, 'users', firebaseUser.uid);
      
      const newUserForFirestore = {
        name: data.name,
        email: firebaseUser.email!,
        role: data.role,
        companyId: data.companyId,
        workgroup: data.workgroup || null,
        location: data.location || null,
        status: data.status ? 'Active' : 'Inactive',
        avatar: `https://placehold.co/100x100.png?text=${data.name.charAt(0)}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(userDocRef, newUserForFirestore)
        .catch(async (serverError) => {
          const permissionError = new FirestorePermissionError({
            path: userDocRef.path,
            operation: 'create',
            requestResourceData: newUserForFirestore,
          });
          errorEmitter.emit('permission-error', permissionError);
        });

      toast({
        title: 'User Created Successfully',
        description: `User ${data.name} has been created and assigned the ${data.role} role.`,
      });
      router.push('/app/admin/users');

    } catch (error: any) {
      console.error('User creation error:', error);
      toast({
        title: 'User Creation Failed',
        description: error.message || 'An unexpected error occurred during user creation.',
        variant: 'destructive',
      });
    } finally {
      if (secondaryApp) {
        await deleteApp(secondaryApp);
      }
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Create New User</h1>
          <p className="text-muted-foreground">Register a new team member for {isOwner ? 'the system' : 'your organization'}.</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/app/admin/users">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Directory
          </Link>
        </Button>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)}>
        <Card className="shadow-xl">
          <CardHeader>
            <CardTitle>User Profile</CardTitle>
            <CardDescription>Enter the basic account details and assign permissions.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Full Name</Label>
                <Input id="name" {...form.register('name')} placeholder="John Doe" disabled={isLoading} />
                {form.formState.errors.name && <p className="text-sm text-destructive mt-1">{form.formState.errors.name.message}</p>}
              </div>
              <div>
                <Label htmlFor="email">Email Address</Label>
                <Input id="email" type="email" {...form.register('email')} placeholder="user@example.com" disabled={isLoading} />
                {form.formState.errors.email && <p className="text-sm text-destructive mt-1">{form.formState.errors.email.message}</p>}
              </div>

              {isOwner ? (
                <div>
                  <Label htmlFor="companyId">Assign Company</Label>
                  <Controller
                    name="companyId"
                    control={form.control}
                    render={({ field }) => (
                      <Select onValueChange={field.onChange} value={field.value || ''} disabled={isLoading}>
                        <SelectTrigger id="companyId">
                          <SelectValue placeholder="-- Select Company --" />
                        </SelectTrigger>
                        <SelectContent>
                          {companies.map((c) => (
                            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {form.formState.errors.companyId && <p className="text-sm text-destructive mt-1">{form.formState.errors.companyId.message}</p>}
                </div>
              ) : (
                 <div className="p-3 bg-muted/50 rounded-md border border-dashed">
                    <Label className="text-xs uppercase text-muted-foreground">Current Company Context</Label>
                    <p className="font-semibold text-sm">{currentUser?.companyId || 'N/A'}</p>
                 </div>
              )}

              <div>
                <Label htmlFor="workgroup">Workgroup (Optional)</Label>
                <Controller
                  name="workgroup"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'} disabled={isLoading}>
                      <SelectTrigger id="workgroup">
                        <SelectValue placeholder="Select workgroup..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">-- No Workgroup --</SelectItem>
                        {workgroups.map((group) => (
                          <SelectItem key={group} value={group}>{group}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <Label htmlFor="role">Role Permission</Label>
                <Controller
                  name="role"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value} disabled={isLoading}>
                      <SelectTrigger id="role">
                        <SelectValue placeholder="Select role tier" />
                      </SelectTrigger>
                      <SelectContent>
                        {rolesAvailable.map((role) => (
                          <SelectItem key={role} value={role}>{role}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.role && <p className="text-sm text-destructive mt-1">{form.formState.errors.role.message}</p>}
              </div>

              <div>
                <Label htmlFor="password">Initial Password</Label>
                <Input id="password" type="password" {...form.register('password')} placeholder="••••••••" disabled={isLoading} />
                {form.formState.errors.password && <p className="text-sm text-destructive mt-1">{form.formState.errors.password.message}</p>}
              </div>
              <div>
                <Label htmlFor="confirmPassword">Confirm Password</Label>
                <Input id="confirmPassword" type="password" {...form.register('confirmPassword')} placeholder="••••••••" disabled={isLoading} />
                {form.formState.errors.confirmPassword && <p className="text-sm text-destructive mt-1">{form.formState.errors.confirmPassword.message}</p>}
              </div>

               <div className="flex items-center space-x-3 pt-2">
                    <Controller
                        name="status"
                        control={form.control}
                        render={({ field }) => (
                            <Switch checked={field.value} onCheckedChange={field.onChange} disabled={isLoading} />
                        )}
                    />
                    <Label>Enabled / Active</Label>
                </div>
            </div>
          </CardContent>
          <CardFooter className="border-t pt-6">
            <Button type="submit" disabled={isLoading} size="lg" className="w-full sm:w-auto">
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
              Create User Account
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
