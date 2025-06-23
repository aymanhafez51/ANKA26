
'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import type { User } from '@/types';
import { Edit, Trash2, PlusCircle, Info, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { format } from 'date-fns';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, orderBy, Timestamp, deleteDoc, doc } from 'firebase/firestore';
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
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    setIsLoading(true);
    const usersCollectionRef = collection(db, 'users');
    const q = query(usersCollectionRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedUsers: User[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        let createdAtISO = new Date().toISOString(); // Default
        if (data.createdAt instanceof Timestamp) {
          createdAtISO = data.createdAt.toDate().toISOString();
        } else if (typeof data.createdAt === 'string') {
          const parsedDate = new Date(data.createdAt);
          if (!isNaN(parsedDate.getTime())) {
            createdAtISO = parsedDate.toISOString();
          } else {
            console.warn(`Invalid date string for user ${doc.id}: ${data.createdAt}`);
          }
        } else if (data.createdAt && typeof data.createdAt.seconds === 'number' && typeof data.createdAt.nanoseconds === 'number') {
          createdAtISO = new Timestamp(data.createdAt.seconds, data.createdAt.nanoseconds).toDate().toISOString();
        }

        fetchedUsers.push({
          id: doc.id,
          name: data.name || 'N/A',
          email: data.email || 'N/A',
          role: data.role || 'Agent',
          status: data.status || 'Inactive',
          workgroup: data.workgroup,
          location: data.location,
          avatar: data.avatar,
          createdAt: createdAtISO,
        });
      });
      setUsers(fetchedUsers);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching users: ", error);
      toast({
        title: 'Error Fetching Users',
        description: 'Could not load user data from the database. Please try again later.',
        variant: 'destructive',
      });
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [toast]);

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    setIsLoading(true);
    try {
      // Note: Deleting a user from Firestore does not delete them from Firebase Auth.
      // Additional logic would be needed for full deletion, potentially using Firebase Functions.
      await deleteDoc(doc(db, 'users', userToDelete.id));
      toast({
        title: 'User Deleted (Firestore)',
        description: `User ${userToDelete.name} has been removed from Firestore. Firebase Auth record still exists.`,
      });
      setUserToDelete(null); // Close dialog
    } catch (error) {
      console.error('Error deleting user:', error);
      toast({
        title: 'Deletion Failed',
        description: 'Could not delete user. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">User Management</h1>
          <p className="text-muted-foreground">Manage users and their roles within the system.</p>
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
          {isLoading && users.length === 0 ? ( // Show loader only if truly loading initial data
            <div className="flex justify-center items-center h-60">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
          ) : !isLoading && users.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md">
              <Info className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">No users found.</p>
              <p className="text-muted-foreground text-sm">Click "Create New User" to add one.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="hidden md:table-cell">Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="hidden sm:table-cell">Workgroup</TableHead>
                  <TableHead className="hidden sm:table-cell">Location</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Created At</TableHead>
                  <TableHead className="text-right w-[100px] sm:w-[120px]">Actions</TableHead>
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
                    <TableCell className="hidden sm:table-cell">{user.workgroup || 'N/A'}</TableCell>
                    <TableCell className="hidden sm:table-cell">{user.location || 'N/A'}</TableCell>
                    <TableCell>
                      <Badge variant={user.status === 'Active' ? 'outline' : 'destructive'} 
                        className={user.status === 'Active' ? 'border-green-500 text-green-700' : ''}>
                        {user.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {user.createdAt ? format(new Date(user.createdAt), 'dd MMM yyyy, HH:mm') : 'N/A'}
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button variant="ghost" size="icon" title="Edit User" className="h-8 w-8" asChild>
                        <Link href={`/app/admin/users/${user.id}/edit`}>
                          <Edit className="h-4 w-4" />
                        </Link>
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" title="Delete User" className="text-destructive hover:text-destructive h-8 w-8" onClick={() => setUserToDelete(user)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This action will delete the user "{userToDelete?.name}" from Firestore. 
                              This does not remove the user from Firebase Authentication. This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel onClick={() => setUserToDelete(null)}>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDeleteUser} className="bg-destructive hover:bg-destructive/90">
                              Delete User (Firestore)
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
