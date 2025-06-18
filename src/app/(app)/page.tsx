'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BarChart, LineChart, Users, CheckCircle, AlertTriangle, Clock, TicketPlus, ListFilter, Bell } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import Image from 'next/image';

// Mock data for dashboard cards
const metrics = [
  { title: 'My Actionable Queue', value: '12', icon: ListFilter, color: 'text-primary' , forRoles: ['Agent', 'Supervisor']},
  { title: 'Total Open Tickets', value: '78', icon: BarChart, color: 'text-accent' , forRoles: ['Supervisor', 'Admin', 'Owner']},
  { title: 'Tickets Closed Today', value: '5', icon: CheckCircle, color: 'text-green-500', forRoles: ['Agent', 'Supervisor', 'Admin', 'Owner'] },
  { title: 'SLA At Risk', value: '3', icon: AlertTriangle, color: 'text-yellow-500', forRoles: ['Agent', 'Supervisor', 'Admin', 'Owner'] },
  { title: 'Overdue Tickets', value: '1', icon: Clock, color: 'text-destructive' , forRoles: ['Supervisor', 'Admin', 'Owner']},
  { title: 'Team Performance', value: '85%', icon: Users, color: 'text-blue-500', forRoles: ['Supervisor'] },
];

export default function DashboardPage() {
  const { user } = useAuth();

  const userMetrics = metrics.filter(metric => user && metric.forRoles.includes(user.role));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, {user?.name}! Here's an overview of your support operations.</p>
        </div>
        {user && (user.role === 'Agent' || user.role === 'Supervisor' || user.role === 'Admin') && (
          <Button asChild size="lg">
            <Link href="/tickets/new">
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
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Ticket Volume Overview</CardTitle>
            <CardDescription>Recent trends in ticket creation and resolution.</CardDescription>
          </CardHeader>
          <CardContent>
            {/* Placeholder for chart */}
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
             {/* Placeholder for activity feed */}
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="flex items-start gap-3 p-3 bg-secondary/30 rounded-md">
                  <div className="bg-primary text-primary-foreground rounded-full h-8 w-8 flex items-center justify-center shrink-0 mt-1">
                    <Bell className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">New high-priority ticket assigned</p>
                    <p className="text-xs text-muted-foreground">Ticket #T{1024+i} requires immediate attention. Assigned {i*5 + 2}m ago.</p>
                  </div>
                </div>
              ))}
            </div>
            <Button variant="link" className="mt-4 w-full" asChild>
                <Link href="/notifications">View all activity</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
       {/* Placeholder for a sortable/filterable ticket table relevant to the user */}
       <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>My Open Tickets</CardTitle>
            <CardDescription>A quick view of your currently open tickets.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[200px] flex items-center justify-center bg-muted/50 rounded-md">
               <p className="text-muted-foreground">Ticket table will be displayed here.</p>
            </div>
             <Button variant="outline" className="mt-4 w-full" asChild>
                <Link href="/tickets/my-created">View all my tickets</Link>
            </Button>
          </CardContent>
        </Card>
    </div>
  );
}
