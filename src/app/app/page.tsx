
'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BarChart, Users, CheckCircle, AlertTriangle, Clock, TicketPlus, ListFilter, Bell } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import Image from 'next/image';

// Mock data for dashboard cards
const metrics = [
  { title: 'My Actionable Queue', value: '0', icon: ListFilter, color: 'text-primary' , forRoles: ['Agent', 'CSC Agent', 'Supervisor']}, // Value changed to 0
  { title: 'Total Open Tickets', value: '0', icon: BarChart, color: 'text-accent' , forRoles: ['Supervisor', 'Admin', 'Owner']}, // Value changed to 0
  { title: 'Tickets Closed Today', value: '0', icon: CheckCircle, color: 'text-green-500', forRoles: ['Agent', 'CSC Agent', 'Supervisor', 'Admin', 'Owner'] }, // Value changed to 0
  { title: 'SLA At Risk', value: '0', icon: AlertTriangle, color: 'text-yellow-500', forRoles: ['Agent', 'CSC Agent', 'Supervisor', 'Admin', 'Owner'] }, // Value changed to 0
  { title: 'Overdue Tickets', value: '0', icon: Clock, color: 'text-destructive' , forRoles: ['Supervisor', 'Admin', 'Owner']}, // Value changed to 0
  { title: 'Team Performance', value: 'N/A', icon: Users, color: 'text-blue-500', forRoles: ['Supervisor'] }, // Value changed to N/A
];

export default function DashboardPage() {
  const { user } = useAuth();

  const userMetrics = metrics.filter(metric => user && metric.forRoles.includes(user.role));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Dashboard</h1>
          <p className="text-muted-foreground">
            {user ? `Welcome back, ${user.name}!` : 'Welcome!'} Here's an overview of your support operations.
          </p>
        </div>
        {user && (user.role === 'Agent' || user.role === 'CSC Agent' || user.role === 'Supervisor' || user.role === 'Admin') && (
          <Button asChild size="lg">
            <Link href="/app/tickets/new">
              <TicketPlus className="mr-2 h-5 w-5" /> Create New Ticket
            </Link>
          </Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
        {userMetrics.map((metric) => (
          <Card key={metric.title} className="shadow-lg hover:shadow-xl transition-shadow duration-300">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{metric.title}</CardTitle>
              <metric.icon className={`h-5 w-5 ${metric.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{metric.value}</div>
              <p className="text-xs text-muted-foreground pt-1">Current status</p>
            </CardContent>
          </Card>
        ))}
         {userMetrics.length === 0 && !user && (
          <Card className="md:col-span-2 lg:col-span-3 xl:col-span-3 shadow-lg">
            <CardContent className="pt-6">
              <p className="text-muted-foreground text-center">Login to view dashboard metrics.</p>
            </CardContent>
          </Card>
        )}
         {userMetrics.length === 0 && user && (
          <Card className="md:col-span-2 lg:col-span-3 xl:col-span-3 shadow-lg">
            <CardContent className="pt-6">
              <p className="text-muted-foreground text-center">No metrics available for your role or no data to display.</p>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Ticket Volume Overview</CardTitle>
            <CardDescription>Recent trends in ticket creation and resolution.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] flex items-center justify-center bg-muted/50 rounded-md">
              <Image src="https://placehold.co/600x300.png" alt="Ticket Volume Chart Placeholder" data-ai-hint="line chart" width={600} height={300} className="object-cover rounded-md" />
            </div>
            <p className="text-sm text-muted-foreground mt-2 text-center">Ticket volume chart will be displayed here.</p>
          </CardContent>
        </Card>
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest updates and important notifications.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
               <div className="text-center text-muted-foreground p-4 border-2 border-dashed rounded-md min-h-[150px] flex flex-col justify-center items-center">
                <Bell className="mx-auto h-10 w-10 mb-2" />
                <p>No recent activity to display.</p>
              </div>
            </div>
            <Button variant="link" className="mt-4 w-full" asChild>
                <Link href="/app/notifications">View all activity</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
       <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>My Open Tickets</CardTitle>
            <CardDescription>A quick view of your currently open tickets.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[200px] flex items-center justify-center bg-muted/50 rounded-md">
               <p className="text-muted-foreground">Ticket table will be displayed here. No open tickets found.</p>
            </div>
             <Button variant="outline" className="mt-4 w-full" asChild>
                <Link href="/app/tickets/my-created">View all my tickets</Link>
            </Button>
          </CardContent>
        </Card>
    </div>
  );
}
