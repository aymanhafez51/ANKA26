
'use client';

import React, { useState, useEffect } from 'react';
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
import { auth, db } from '@/lib/firebase';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, serverTimestamp, collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { ALL_ROLES } from '@/config/site';
import type { User, Role } from '@/types';
import { Switch } from '@/components/ui/switch';

const newUserFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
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
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [workgroups, setWorkgroups] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);

  const form = useForm<NewUserFormValues>({
    resolver: zodResolver(newUserFormSchema),
    defaultValues: {
      name: '',
      email: '',
      workgroup: '',
      location: '',
      role: 'Agent',
      status: true,
      password: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    const workgroupUnsubscribe = onSnapshot(
      query(collection(db, 'workgroups'), orderBy('name', 'asc')),
      (snapshot) => {
        setWorkgroups(snapshot.docs.map((doc) => doc.data().name));
      },
      (error) => {
        console.error('Error fetching workgroups:', error);
        toast({
          title: 'Error',
          description: 'Could not fetch workgroups.',
          variant: 'destructive',
        });
      }
    );
    
    const locationUnsubscribe = onSnapshot(
      query(collection(db, 'ticketLocations'), orderBy('name', 'asc')),
      (snapshot) => {
        setLocations(snapshot.docs.map((doc) => doc.data().name));
      },
      (error) => {
        console.error('Error fetching locations:', error);
        toast({
          title: 'Error',
          description: 'Could not fetch locations.',
          variant: 'destructive',
        });
      }
    );

    return () => {
      workgroupUnsubscribe();
      locationUnsubscribe();
    }
  }, [toast]);

  const onSubmit = async (data: NewUserFormValues) => {
    setIsLoading(true);
    try {
      // Create user in Firebase Auth first
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const firebaseUser = userCredential.user;

      // Then, create the user profile in Firestore
      const userDocRef = doc(db, 'users', firebaseUser.uid);
      
      const newUserForFirestore: Omit<User, 'id' | 'createdAt' | 'updatedAt'> & { createdAt: any; updatedAt: any } = {
        name: data.name,
        email: firebaseUser.email!,
        role: data.role,
        workgroup: data.workgroup || null, // Ensure null if empty
        location: data.location || null,   // Ensure null if empty
        status: data.status ? 'Active' : 'Inactive',
        avatar: `https://placehold.co/100x100.png?text=${data.name.charAt(0)}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(userDocRef, newUserForFirestore);

      toast({
        title: 'User Created Successfully',
        description: `User ${data.name} has been created with the role ${data.role}.`,
      });
      form.reset();
      router.push('/app/admin/users');

    } catch (error: any) {
      let errorMessage = 'Failed to create user. Please try again.';
      if (error.code === 'auth/email-already-in-use') {
        errorMessage = 'This email address is already in use.';
      } else if (error.code === 'auth/weak-password') {
        errorMessage = 'The password is too weak.';
      }
      console.error('Create user error:', error);
      toast({
        title: 'User Creation Failed',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Create New User</h1>
          <p className="text-muted-foreground">Fill in the details to add a new user to the system.</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/app/admin/users">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to User List
          </Link>
        </Button>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)}>
        <Card className="shadow-xl">
          <CardHeader>
            <CardTitle>User Details</CardTitle>
            <CardDescription>Provide the necessary information for the new user account.</CardDescription>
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
              <div>
                <Label htmlFor="workgroup">Workgroup (Optional)</Label>
                <Controller
                  name="workgroup"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'} disabled={isLoading}>
                      <SelectTrigger id="workgroup">
                        <SelectValue placeholder="Select a workgroup" />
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
                 {form.formState.errors.workgroup && <p className="text-sm text-destructive mt-1">{form.formState.errors.workgroup.message}</p>}
              </div>
              <div>
                <Label htmlFor="location">Location (Optional)</Label>
                 <Controller
                  name="location"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'} disabled={isLoading}>
                      <SelectTrigger id="location">
                        <SelectValue placeholder="Select a location" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">-- No Location --</SelectItem>
                        {locations.map((loc) => (
                          <SelectItem key={loc} value={loc}>{loc}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.location && <p className="text-sm text-destructive mt-1">{form.formState.errors.location.message}</p>}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <Label htmlFor="role">Role</Label>
                <Controller
                  name="role"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isLoading}>
                      <SelectTrigger id="role">
                        <SelectValue placeholder="Select a role" />
                      </SelectTrigger>
                      <SelectContent>
                        {ALL_ROLES.map((role) => (
                          <SelectItem key={role} value={role}>{role}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.role && <p className="text-sm text-destructive mt-1">{form.formState.errors.role.message}</p>}
              </div>
               <div>
                <Label htmlFor="status-switch" className="mb-2 block">Status</Label>
                 <div className="flex items-center space-x-3">
                    <Controller
                        name="status"
                        control={form.control}
                        render={({ field }) => (
                            <Switch
                                id="status-switch"
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                disabled={isLoading}
                                aria-readonly={isLoading}
                            />
                        )}
                    />
                    <Label htmlFor="status-switch" className="text-muted-foreground font-normal">
                        {form.watch('status') ? 'Active' : 'Inactive'}
                    </Label>
                 </div>
                 <p className="text-xs text-muted-foreground mt-1">New user will be set to this status upon creation.</p>
                {form.formState.errors.status && <p className="text-sm text-destructive mt-1">{form.formState.errors.status.message}</p>}
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" {...form.register('password')} placeholder="••••••••" disabled={isLoading} />
                {form.formState.errors.password && <p className="text-sm text-destructive mt-1">{form.formState.errors.password.message}</p>}
              </div>
              <div>
                <Label htmlFor="confirmPassword">Confirm Password</Label>
                <Input id="confirmPassword" type="password" {...form.register('confirmPassword')} placeholder="••••••••" disabled={isLoading} />
                {form.formState.errors.confirmPassword && <p className="text-sm text-destructive mt-1">{form.formState.errors.confirmPassword.message}</p>}
              </div>
            </div>
          </CardContent>
          <CardFooter className="border-t pt-6">
            <Button type="submit" disabled={isLoading} size="lg">
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
              Create User Account
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
