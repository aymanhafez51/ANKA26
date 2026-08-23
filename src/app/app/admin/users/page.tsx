'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import type { User } from '@/types';
import { Edit, Trash2, PlusCircle, Info, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { collection, onSnapshot, query, orderBy, Timestamp, deleteDoc, doc, where } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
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
  const [companies, setCompanies] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [indexError, setIndexError] = useState(false);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!currentUser) return;

    setIsLoading(true);
    setIndexError(false);
    const usersRef = collection(db, 'users');
    
    // Filter users by company unless user is Owner
    const q = currentUser.role === 'Owner'
      ? query(usersRef, orderBy('createdAt', 'desc'))
      : query(usersRef, where('companyId', '==', currentUser.companyId), orderBy('createdAt', 'desc'));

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
        toast({
          title: "Database Index Required",
          description: "The database is currently optimizing for this view. Please wait a moment for the index to build.",
          variant: "destructive",
        });
      }
      setIsLoading(false);
    });

    const companyUnsubscribe = onSnapshot(collection(db, 'companies'), (snapshot) => {
        const companyMap: Record<string, string> = {};
        snapshot.docs.forEach(doc => {
            companyMap[doc.id] = doc.data().name;
        });
        setCompanies(companyMap);
    });

    return () => {
        unsubscribe();
        companyUnsubscribe();
    }
  }, [currentUser, toast]);

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    try {
      await deleteDoc(doc(db, 'users', userToDelete.id));
      toast({ title: 'User Deleted', description: `${userToDelete.name} removed from Firestore.` });
      setUserToDelete(null);
    } catch (error) {
      console.error('Error deleting user:', error);
      toast({ title: 'Error', description: 'Failed to delete user.', variant: 'destructive' });
    }
  };


  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">User Management</h1>
          <p className="text-muted-foreground">Manage users and their roles within {currentUser?.role === 'Owner' ? 'the entire system' : 'your company'}.</p>
        </div>
        <Button asChild>
          <Link href="/app/admin/users/new">
            <PlusCircle className="mr-2 h-5 w-5" /> Create New User
          </Link>
        </Button>
      </div>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>Users List ({users.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center h-60">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
          ) : indexError ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md bg-destructive/5 text-destructive">
              <AlertCircle className="h-12 w-12 mb-4" />
              <p className="text-lg font-semibold">Database Indexing in Progress</p>
              <p className="text-sm text-center max-w-md px-4">Firestore is currently building the necessary indexes to filter users by company. This usually takes 2-5 minutes. Please refresh the page shortly.</p>
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md">
              <Info className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">No users found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden md:table-cell">Email</TableHead>
                    <TableHead>Role</TableHead>
                    {currentUser?.role === 'Owner' && <TableHead>Company</TableHead>}
                    <TableHead className="hidden sm:table-cell">Workgroup</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">{user.name}</TableCell>
                      <TableCell className="hidden md:table-cell">{user.email}</TableCell>
                      <TableCell>
                        <Badge variant={user.role === 'Admin' || user.role === 'Owner' ? 'default' : 'secondary'}>
                          {user.role}
                        </Badge>
                      </TableCell>
                      {currentUser?.role === 'Owner' && (
                        <TableCell>
                          <Badge variant="outline">{companies[user.companyId || ''] || 'N/A'}</Badge>
                        </TableCell>
                      )}
                      <TableCell className="hidden sm:table-cell">{user.workgroup || 'N/A'}</TableCell>
                      <TableCell>
                        <Badge variant={user.status === 'Active' ? 'outline' : 'destructive'} 
                          className={user.status === 'Active' ? 'border-green-500 text-green-700' : ''}>
                          {user.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button variant="ghost" size="icon" asChild>
                          <Link href={`/app/admin/users/${user.id}/edit`}>
                            <Edit className="h-4 w-4" />
                          </Link>
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setUserToDelete(user)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will delete the user profile for "{userToDelete?.name}". This cannot be undone.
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