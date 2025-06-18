
'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import type { User } from '@/types';
import { Eye, Edit, Trash2, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { format } from 'date-fns';

// Mock user data (replace with actual data fetching in a real app)
const mockUsers: User[] = [
  { id: 'agent-001', name: 'Alex Agent', email: 'alex.agent@example.com', role: 'Agent', status: 'Active', createdAt: new Date(2023, 0, 15).toISOString(), avatar: 'https://placehold.co/100x100.png' },
  { id: 'supervisor-001', name: 'Sam Supervisor', email: 'sam.supervisor@example.com', role: 'Supervisor', status: 'Active', createdAt: new Date(2023, 1, 20).toISOString(), avatar: 'https://placehold.co/100x100.png' },
  { id: 'admin-001', name: 'Adam Admin', email: 'adam.admin@example.com', role: 'Admin', status: 'Active', createdAt: new Date(2022, 11, 10).toISOString(), avatar: 'https://placehold.co/100x100.png' },
  { id: 'owner-001', name: 'Olivia Owner', email: 'olivia.owner@example.com', role: 'Owner', status: 'Inactive', createdAt: new Date(2022, 10, 5).toISOString(), avatar: 'https://placehold.co/100x100.png' },
  { id: 'agent-002', name: 'Brenda Buffer', email: 'brenda.buffer@example.com', role: 'Agent', status: 'Active', createdAt: new Date(2023, 2, 25).toISOString(), avatar: 'https://placehold.co/100x100.png' },
  { id: 'agent-003', name: 'Charles Case', email: 'charles.case@example.com', role: 'Agent', status: 'Inactive', createdAt: new Date(2023, 3, 1).toISOString(), avatar: 'https://placehold.co/100x100.png' },
];

const getInitials = (name: string) => {
    const names = name.split(' ');
    if (names.length === 1) return names[0][0]?.toUpperCase() || '';
    return (names[0][0] || '') + (names[names.length - 1][0] || '');
};

export default function UserManagementPage() {
  const users = mockUsers;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">User Management</h1>
          <p className="text-muted-foreground">View and manage users in the system.</p>
        </div>
        <Button asChild>
          <Link href="/admin/users/new">
            <PlusCircle className="mr-2 h-5 w-5" /> Add New User
          </Link>
        </Button>
      </div>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>All Users</CardTitle>
          <CardDescription>A list of all registered users.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[60px] hidden sm:table-cell">Avatar</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Created At</TableHead>
                <TableHead className="text-right w-[130px] sm:w-[150px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="hidden sm:table-cell">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={user.avatar} alt={user.name} data-ai-hint="abstract avatar" />
                      <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                    </Avatar>
                  </TableCell>
                  <TableCell className="font-medium">{user.name}</TableCell>
                  <TableCell className="hidden md:table-cell">{user.email}</TableCell>
                  <TableCell>
                    <Badge variant={user.role === 'Admin' || user.role === 'Owner' ? 'default' : 'secondary'}>
                      {user.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.status === 'Active' ? 'outline' : 'destructive'}>
                      {user.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">{format(new Date(user.createdAt), 'PPP')}</TableCell>
                  <TableCell className="text-right space-x-1">
                    <Button variant="ghost" size="icon" title="View User" className="h-8 w-8">
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" title="Edit User" className="h-8 w-8">
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" title="Delete User" className="text-destructive hover:text-destructive h-8 w-8">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
