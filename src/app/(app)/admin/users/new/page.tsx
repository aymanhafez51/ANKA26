
'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function NewUserPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Create New User</h1>
          <p className="text-muted-foreground">Fill in the details to add a new user.</p>
        </div>
         <Button variant="outline" asChild>
            <Link href="/admin/users">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to User List
            </Link>
        </Button>
      </div>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>New User Form</CardTitle>
          <CardDescription>User creation form will be here.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-60 bg-muted/50 rounded-md">
            <p className="text-muted-foreground">User creation form placeholder.</p>
          </div>
          {/* Actual form fields would go here */}
        </CardContent>
      </Card>
    </div>
  );
}
