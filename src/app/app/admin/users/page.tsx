
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import type { User, Company } from '@/types';
import { Edit, Trash2, PlusCircle, Info, Loader2, AlertCircle, Building2, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { collection, onSnapshot, query, orderBy, Timestamp, deleteDoc, doc, where } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [indexError, setIndexError] = useState(false);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const { toast } = useToast();

  const isOwner = currentUser?.role === 'Owner';

  useEffect(() => {
    if (!currentUser) return;

    setIsLoading(true);
    setIndexError(false);
    const usersRef = collection(db, 'users');
    
    let q;
    if (isOwner) {
      if (companyFilter === 'all') {
        q = query(usersRef, orderBy('createdAt', 'desc'));
      } else {
        q = query(usersRef, where('companyId', '==', companyFilter), orderBy('createdAt', 'desc'));
      }
    } else {
      q = query(usersRef, where('companyId', '==', currentUser.companyId), orderBy('createdAt', 'desc'));
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedUsers: User[] = snapshot.docs.map(doc => {
        const data = doc.data();
        let createdAtISO = new Date().toISOString();
        if (data.createdAt instanceof Timestamp) {
          createdAtISO = data.createdAt.toDate().toISOString();
        }
        return { id: doc.id, ...data, createdAt: createdAtISO } as User;
      });
      setUsers(fetchedUsers);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching users:", error);
      if (error.code === 'failed-precondition' && error.message.includes('index')) {
        setIndexError(true);
      }
      setIsLoading(false);
    });

    const companyUnsubscribe = onSnapshot(query(collection(db, 'companies'), orderBy('name', 'asc')), (snapshot) => {
        setCompanies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company)));
    });

    return () => {
        unsubscribe();
        companyUnsubscribe();
    }
  }, [currentUser, companyFilter, isOwner]);

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    try {
      await deleteDoc(doc(db, 'users', userToDelete.id));
      toast({ title: 'User Deleted', description: `${userToDelete.name} removed from database.` });
      setUserToDelete(null);
    } catch (error) {
      console.error('Error deleting user:', error);
      toast({ title: 'Error', description: 'Failed to delete user.', variant: 'destructive' });
    }
  };

  const getCompanyName = (companyId: string) => {
    return companies.find(c => c.id === companyId)?.name || 'N/A';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">User Management</h1>
          <p className="text-muted-foreground">Oversee user accounts and access levels.</p>
        </div>
        <Button asChild>
          <Link href="/app/admin/users/new">
            <PlusCircle className="mr-2 h-5 w-5" /> Create New User
          </Link>
        </Button>
      </div>

      {isOwner && (
        <Card className="border-accent/20 bg-accent/5">
          <CardHeader className="pb-3">
             <div className="flex items-center gap-2">
              <Filter className="h-5 w-5 text-accent" />
              <CardTitle className="text-lg">Filter by Company</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <Select value={companyFilter} onValueChange={setCompanyFilter}>
              <SelectTrigger className="w-full sm:w-[350px] bg-background">
                <SelectValue placeholder="All Companies" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">-- View All Companies --</SelectItem>
                {companies.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      )}

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>Users Directory ({users.length})</CardTitle>
          <CardDescription>
            {isOwner && companyFilter !== 'all' 
              ? `Viewing users for ${getCompanyName(companyFilter)}`
              : isOwner ? 'Viewing all users in the system' : `Viewing users for your organization`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center h-60">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
          ) : indexError ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md bg-destructive/5 text-destructive">
              <AlertCircle className="h-12 w-12 mb-4" />
              <p className="text-lg font-semibold">Database Index Required</p>
              <p className="text-sm text-center max-w-md px-4">Firestore is currently building an index for this company view. Please refresh in a few minutes.</p>
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md">
              <Info className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">No users found for this selection.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden md:table-cell">Email</TableHead>
                    <TableHead>Role</TableHead>
                    {isOwner && <TableHead>Company</TableHead>}
                    <TableHead className="hidden sm:table-cell">Workgroup</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.name}</TableCell>
                      <TableCell className="hidden md:table-cell">{u.email}</TableCell>
                      <TableCell>
                        <Badge variant={u.role === 'Admin' || u.role === 'Owner' ? 'default' : 'secondary'}>
                          {u.role}
                        </Badge>
                      </TableCell>
                      {isOwner && (
                        <TableCell>
                          <Badge variant="outline">{getCompanyName(u.companyId || '')}</Badge>
                        </TableCell>
                      )}
                      <TableCell className="hidden sm:table-cell">{u.workgroup || 'N/A'}</TableCell>
                      <TableCell>
                        <Badge variant={u.status === 'Active' ? 'outline' : 'destructive'} 
                          className={u.status === 'Active' ? 'border-green-500 text-green-700' : ''}>
                          {u.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button variant="ghost" size="icon" asChild>
                          <Link href={`/app/admin/users/${u.id}/edit`}>
                            <Edit className="h-4 w-4" />
                          </Link>
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setUserToDelete(u)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete User Account?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will remove "{userToDelete?.name}" from the system. This action is irreversible.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel onClick={() => setUserToDelete(null)}>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={handleDeleteUser} className="bg-destructive hover:bg-destructive/90">
                                Delete User
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
