
'use client';

import React, { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft, Loader2, Save } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { doc, getDoc, updateDoc, serverTimestamp, collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { ALL_ROLES } from '@/config/site';
import type { User, Role } from '@/types';
import { Switch } from '@/components/ui/switch';

const editUserFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  workgroup: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  role: z.enum(ALL_ROLES as [Role, ...Role[]], { required_error: 'Role is required' }),
  status: z.boolean(),
});

type EditUserFormValues = z.infer<typeof editUserFormSchema>;

export default function EditUserPage() {
  const router = useRouter();
  const params = useParams();
  const userId = params.userId as string;
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingUser, setIsFetchingUser] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [workgroups, setWorkgroups] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);

  const form = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserFormSchema),
    defaultValues: {
      name: '',
      workgroup: '',
      location: '',
      role: 'Agent',
      status: true,
    },
  });

  useEffect(() => {
    if (!userId) return;
    setIsFetchingUser(true);
    const fetchUser = async () => {
      try {
        const userDocRef = doc(db, 'users', userId);
        const userDocSnap = await getDoc(userDocRef);
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data() as User;
          form.reset({
            name: userData.name,
            role: userData.role,
            status: userData.status === 'Active',
            workgroup: userData.workgroup || '',
            location: userData.location || '',
          });
          setUserEmail(userData.email);
        } else {
          toast({
            title: 'User Not Found',
            description: 'The user you are trying to edit does not exist.',
            variant: 'destructive',
          });
          router.push('/app/admin/users');
        }
      } catch (error) {
        console.error('Error fetching user:', error);
        toast({
          title: 'Error Fetching User',
          description: 'Could not load user data. Please try again.',
          variant: 'destructive',
        });
      } finally {
        setIsFetchingUser(false);
      }
    };
    fetchUser();
  }, [userId, form, router, toast]);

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
    };
  }, [toast]);

  const onSubmit = async (data: EditUserFormValues) => {
    setIsLoading(true);
    try {
      const userDocRef = doc(db, 'users', userId);
      await updateDoc(userDocRef, {
        name: data.name,
        role: data.role,
        status: data.status ? 'Active' : 'Inactive',
        workgroup: data.workgroup || null, // Store as null if empty
        location: data.location || null, // Store as null if empty
        updatedAt: serverTimestamp(), // Firestore server timestamp for updates
      });

      toast({
        title: 'User Updated Successfully',
        description: `User ${data.name}'s details have been updated.`,
      });
      router.push('/app/admin/users');
    } catch (error: any) {
      console.error('Update user error:', error);
      toast({
        title: 'User Update Failed',
        description: 'Failed to update user. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isFetchingUser) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Edit User</h1>
          <p className="text-muted-foreground">Modify the details for {form.getValues('name') || 'user'}.</p>
          {userEmail && <p className="text-sm text-muted-foreground">Email: {userEmail} (cannot be changed)</p>}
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
            <CardDescription>Update the user's information below.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Full Name</Label>
                <Input id="name" {...form.register('name')} placeholder="John Doe" disabled={isLoading} />
                {form.formState.errors.name && <p className="text-sm text-destructive mt-1">{form.formState.errors.name.message}</p>}
              </div>
              
              <div>
                <Label htmlFor="role">Role</Label>
                <Controller
                  name="role"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value} disabled={isLoading}>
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
                <p className="text-xs text-muted-foreground mt-1">Inactive users cannot log in to the application.</p>
                {form.formState.errors.status && <p className="text-sm text-destructive mt-1">{form.formState.errors.status.message}</p>}
              </div>

            </div>

            <div className="space-y-4">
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
          </CardContent>
          <CardFooter className="border-t pt-6">
            <Button type="submit" disabled={isLoading || isFetchingUser} size="lg">
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save Changes
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
