
'use client';

import React, { useState, useEffect, useMemo } from 'react';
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
import { useAuth } from '@/contexts/AuthContext';
import { doc, getDoc, updateDoc, serverTimestamp, collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';
import { ALL_ROLES } from '@/config/site';
import type { User, Role, Company } from '@/types';
import { Switch } from '@/components/ui/switch';

const editUserFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  companyId: z.string().min(1, 'Company is required'),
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
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingUser, setIsFetchingUser] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [workgroups, setWorkgroups] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);

  const isOwner = currentUser?.role === 'Owner';

  const rolesAvailable = useMemo(() => {
    if (isOwner) return ALL_ROLES;
    return ALL_ROLES.filter(role => role !== 'Owner');
  }, [isOwner]);

  const form = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserFormSchema),
    defaultValues: {
      name: '',
      companyId: '',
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
          
          // Security check: Don't allow editing users from other companies unless Owner
          if (!isOwner && userData.companyId !== currentUser?.companyId) {
            toast({ title: 'Access Denied', description: 'You cannot edit users from other companies.', variant: 'destructive' });
            router.push('/app/admin/users');
            return;
          }

          form.reset({
            name: userData.name,
            companyId: userData.companyId || '',
            role: userData.role,
            status: userData.status === 'Active',
            workgroup: userData.workgroup || '',
            location: userData.location || '',
          });
          setUserEmail(userData.email);
        } else {
          router.push('/app/admin/users');
        }
      } catch (error) {
        console.error('Error fetching user:', error);
      } finally {
        setIsFetchingUser(false);
      }
    };
    fetchUser();
  }, [userId, currentUser, isOwner, form, router, toast]);

  useEffect(() => {
    if (!currentUser) return;

    const wgQuery = isOwner 
      ? query(collection(db, 'workgroups'), orderBy('name', 'asc'))
      : query(collection(db, 'workgroups'), where('companyId', '==', currentUser.companyId), orderBy('name', 'asc'));

    const workgroupUnsubscribe = onSnapshot(wgQuery, (snapshot) => {
        setWorkgroups(snapshot.docs.map((doc) => doc.data().name));
      }
    );

    const locQuery = isOwner
      ? query(collection(db, 'ticketLocations'), orderBy('name', 'asc'))
      : query(collection(db, 'ticketLocations'), where('companyId', '==', currentUser.companyId), orderBy('name', 'asc'));

    const locationUnsubscribe = onSnapshot(locQuery, (snapshot) => {
        setLocations(snapshot.docs.map((doc) => doc.data().name));
      }
    );

    if (isOwner) {
      onSnapshot(query(collection(db, 'companies'), orderBy('name', 'asc')), (snapshot) => {
        setCompanies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company)));
      });
    }

    return () => {
      workgroupUnsubscribe();
      locationUnsubscribe();
    };
  }, [currentUser, isOwner]);

  const onSubmit = async (data: EditUserFormValues) => {
    setIsLoading(true);
    try {
      const userDocRef = doc(db, 'users', userId);
      await updateDoc(userDocRef, {
        name: data.name,
        companyId: data.companyId,
        role: data.role,
        status: data.status ? 'Active' : 'Inactive',
        workgroup: data.workgroup || null,
        location: data.location || null,
        updatedAt: serverTimestamp(),
      });

      toast({ title: 'User Updated', description: `${data.name}'s profile has been updated.` });
      router.push('/app/admin/users');
    } catch (error: any) {
      console.error('Update user error:', error);
      toast({ title: 'Error', description: 'Failed to update user.', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  if (isFetchingUser) {
    return <div className="flex justify-center items-center h-screen"><Loader2 className="h-12 w-12 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Edit User</h1>
          <p className="text-muted-foreground">Modify details for {form.getValues('name')}.</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/app/admin/users"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Link>
        </Button>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)}>
        <Card className="shadow-xl">
          <CardHeader>
            <CardTitle>Account Information</CardTitle>
            <CardDescription>Email: {userEmail}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">Full Name</Label>
                <Input id="name" {...form.register('name')} disabled={isLoading} />
                {form.formState.errors.name && <p className="text-sm text-destructive mt-1">{form.formState.errors.name.message}</p>}
              </div>

              {isOwner && (
                <div>
                  <Label htmlFor="companyId">Company</Label>
                  <Controller
                    name="companyId"
                    control={form.control}
                    render={({ field }) => (
                      <Select onValueChange={field.onChange} value={field.value} disabled={isLoading}>
                        <SelectTrigger id="companyId">
                          <SelectValue placeholder="Select a company" />
                        </SelectTrigger>
                        <SelectContent>
                          {companies.map((c) => (
                            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              )}
              
              <div>
                <Label htmlFor="role">Role</Label>
                <Controller
                  name="role"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value} disabled={isLoading}>
                      <SelectTrigger id="role"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {rolesAvailable.map((role) => (
                          <SelectItem key={role} value={role}>{role}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-4">
                <div>
                    <Label htmlFor="workgroup">Workgroup</Label>
                    <Controller
                    name="workgroup"
                    control={form.control}
                    render={({ field }) => (
                        <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'} disabled={isLoading}>
                        <SelectTrigger id="workgroup"><SelectValue /></SelectTrigger>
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
                <div>
                    <Label htmlFor="location">Location</Label>
                    <Controller
                    name="location"
                    control={form.control}
                    render={({ field }) => (
                        <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'} disabled={isLoading}>
                        <SelectTrigger id="location"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="none">-- No Location --</SelectItem>
                            {locations.map((loc) => (
                            <SelectItem key={loc} value={loc}>{loc}</SelectItem>
                            ))}
                        </SelectContent>
                        </Select>
                    )}
                    />
                </div>

                <div className="flex items-center space-x-3 pt-6">
                    <Controller
                        name="status"
                        control={form.control}
                        render={({ field }) => (
                            <Switch checked={field.value} onCheckedChange={field.onChange} disabled={isLoading} />
                        )}
                    />
                    <Label>Active Status</Label>
                </div>
            </div>
          </CardContent>
          <CardFooter className="border-t pt-6">
            <Button type="submit" disabled={isLoading} size="lg">
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save Changes
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
