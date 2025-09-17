

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { BarChart as BarChartIcon, Users, CheckCircle, AlertTriangle, Clock, TicketPlus, ListFilter, Bell, Loader2, Inbox, ChevronLeft, ChevronRight, AreaChart } from 'lucide-react';
import { Bar, BarChart, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, where, Timestamp } from 'firebase/firestore';
import type { Ticket } from '@/types';
import { format, formatDistanceToNow, isToday, subDays, addDays, startOfDay, endOfDay } from 'date-fns';
import { useNotifications } from '@/contexts/NotificationContext';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';


interface ChartDataPoint {
  date: string;
  created: number;
  resolved: number;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { notifications } = useNotifications();
  const [isLoading, setIsLoading] = useState(true);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [chartDateOffset, setChartDateOffset] = useState(0); // For chart navigation
  const [metrics, setMetrics] = useState({
    myActionableQueue: 0,
    totalOpenTickets: 0,
    ticketsClosedToday: 0,
    slaAtRisk: 0,
    overdueTickets: 0,
    unassignedTickets: 0,
  });

  const recentNotifications = notifications.slice(0, 5);
  
  const chartData = useMemo(() => {
    const today = new Date();
    const endDate = addDays(today, chartDateOffset * 7);
    
    const dateRange = Array.from({ length: 7 }).map((_, i) => {
        const d = subDays(endDate, i);
        return format(d, 'MMM d');
    }).reverse();

    const data: ChartDataPoint[] = dateRange.map(day => ({
        date: day,
        created: 0,
        resolved: 0,
    }));

    const rangeStart = startOfDay(subDays(endDate, 6));
    const rangeEnd = endOfDay(endDate);

    tickets.forEach(ticket => {
        if (ticket.createdAt) {
            const createdAtDate = ticket.createdAt instanceof Timestamp ? ticket.createdAt.toDate() : new Date(ticket.createdAt as string);
            if (createdAtDate >= rangeStart && createdAtDate <= rangeEnd) {
                const formattedDate = format(createdAtDate, 'MMM d');
                const dayData = data.find(d => d.date === formattedDate);
                if (dayData) {
                    dayData.created++;
                }
            }
        }
        
        const resolvedOrClosedAt = ticket.resolvedAt || ticket.closedAt;
        if (resolvedOrClosedAt) {
            const resolvedAtDate = resolvedOrClosedAt instanceof Timestamp ? resolvedOrClosedAt.toDate() : new Date(resolvedOrClosedAt as string);
            if (resolvedAtDate >= rangeStart && resolvedAtDate <= rangeEnd) {
                const formattedDate = format(resolvedAtDate, 'MMM d');
                const dayData = data.find(d => d.date === formattedDate);
                if (dayData) {
                    dayData.resolved++;
                }
            }
        }
    });

    return data;
  }, [tickets, chartDateOffset]);

  const myOpenTickets = useMemo(() => {
    if (!user) return [];
    return tickets
        .filter(ticket => ticket.assignedToUserId === user.id && ticket.status !== 'Resolved' && ticket.status !== 'Closed')
        .slice(0, 5); // Display max 5 on dashboard
  }, [tickets, user]);
  
  const chartConfig = {
      created: {
          label: 'Created',
          color: 'hsl(var(--primary))',
      },
      resolved: {
          label: 'Resolved',
          color: 'hsl(var(--chart-2))',
      },
  };


  useEffect(() => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    const q = query(ticketsCollectionRef);

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      let myActionableQueueCount = 0;
      let totalOpenTicketsCount = 0;
      let ticketsClosedTodayCount = 0;
      let slaAtRiskCount = 0;
      let overdueTicketsCount = 0;
      let unassignedTicketsCount = 0;
      
      const fetchedTickets: Ticket[] = [];
      const now = new Date();
      const twentyFourHoursAgo = subDays(now, 1);

      querySnapshot.forEach((doc) => {
        const ticket = { id: doc.id, ...doc.data() } as Ticket;
        fetchedTickets.push(ticket);

        const isOpen = ticket.status && ticket.status !== 'Resolved' && ticket.status !== 'Closed';

        if (isOpen) {
            totalOpenTicketsCount++;
            
            // My Actionable Queue
            if (ticket.assignedToUserId === user.id) {
              myActionableQueueCount++;
            }
            
            // Unassigned Tickets
            if (!ticket.assignedToUserId && !ticket.assignedToWorkgroupId) {
              unassignedTicketsCount++;
            }

            // SLA Calculation
            if (ticket.slaDueDate) {
              const slaDueDate = ticket.slaDueDate instanceof Timestamp ? ticket.slaDueDate.toDate() : new Date(ticket.slaDueDate as string);
              if (now > slaDueDate) {
                if (now.getTime() - slaDueDate.getTime() <= 24 * 60 * 60 * 1000) {
                  // Breached within the last 24 hours
                  slaAtRiskCount++;
                } else {
                  // Breached more than 24 hours ago
                  overdueTicketsCount++;
                }
              }
            }
        }
        
        // Tickets Closed Today
        const closedOrResolvedDate = ticket.closedAt || ticket.resolvedAt;
        if ((ticket.status === 'Closed' || ticket.status === 'Resolved') && closedOrResolvedDate) {
          const closedDate = closedOrResolvedDate instanceof Timestamp ? closedOrResolvedDate.toDate() : new Date(closedOrResolvedDate as string);
          if (isToday(closedDate)) {
            ticketsClosedTodayCount++;
          }
        }
      });
      
      setTickets(fetchedTickets);
      setMetrics({
        myActionableQueue: myActionableQueueCount,
        totalOpenTickets: totalOpenTicketsCount,
        ticketsClosedToday: ticketsClosedTodayCount,
        slaAtRisk: slaAtRiskCount,
        overdueTickets: overdueTicketsCount,
        unassignedTickets: unassignedTicketsCount,
      });
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching dashboard metrics: ", error);
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const metricCards = [
    { title: 'My Actionable Queue', value: metrics.myActionableQueue, icon: ListFilter, color: 'text-primary', forRoles: ['Agent', 'CSC Agent', 'Supervisor'], href: '/app/overview' },
    { title: 'Total Open Tickets', value: metrics.totalOpenTickets, icon: BarChartIcon, color: 'text-accent', forRoles: ['Supervisor', 'Admin', 'Owner'], href: '/app/tickets/open' },
    { title: 'Unassigned Tickets', value: metrics.unassignedTickets, icon: Inbox, color: 'text-orange-500', forRoles: ['Admin', 'Supervisor', 'CSC Agent'], href: '/app/tickets/unassigned' },
    { title: 'Tickets Closed Today', value: metrics.ticketsClosedToday, icon: CheckCircle, color: 'text-green-500', forRoles: ['Agent', 'CSC Agent', 'Supervisor', 'Admin', 'Owner'] },
    { title: 'SLA At Risk', value: metrics.slaAtRisk, icon: AlertTriangle, color: 'text-yellow-500', forRoles: ['Agent', 'CSC Agent', 'Supervisor', 'Admin', 'Owner'] },
    { title: 'Overdue Tickets', value: metrics.overdueTickets, icon: Clock, color: 'text-destructive', forRoles: ['Supervisor', 'Admin', 'Owner'] },
    { title: 'Reports', value: 'Analytics', icon: AreaChart, color: 'text-blue-500', forRoles: ['Supervisor', 'Admin', 'Owner'], href: '/app/admin/reports' },
  ];

  const userMetrics = metricCards.filter(metric => user && metric.forRoles.includes(user.role));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Dashboard</h1>
          <p className="text-muted-foreground">
            {user ? `Welcome back, ${user.name}!` : 'Welcome!'} Here's an overview of your support operations.
          </p>
        </div>
        {user && (user.role === 'CSC Agent' || user.role === 'Supervisor') && (
          <Button asChild size="lg">
            <Link href="/app/tickets/new">
              <TicketPlus className="mr-2 h-5 w-5" /> Create New Ticket
            </Link>
          </Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
        {userMetrics.map((metric) => {
          const CardComponent = (
            <Card className="shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{metric.title}</CardTitle>
                <metric.icon className={`h-5 w-5 ${metric.color}`} />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">
                  {isLoading && typeof metric.value === 'number' ? <Loader2 className="h-7 w-7 animate-spin" /> : metric.value}
                </div>
                <p className="text-xs text-muted-foreground pt-1">{typeof metric.value === 'number' ? 'Current status' : 'View Details'}</p>
              </CardContent>
            </Card>
          );
          
          if(metric.href){
              return (
                <Link href={metric.href} key={metric.title}>
                    {CardComponent}
                </Link>
              )
          }
          return (
            <React.Fragment key={metric.title}>
              {CardComponent}
            </React.Fragment>
          )

        })}
         {userMetrics.length === 0 && !user && (
          <Card className="md:col-span-2 lg:col-span-3 xl:col-span-3 shadow-lg">
            <CardContent className="pt-6">
              <p className="text-muted-foreground text-center">Login to view dashboard metrics.</p>
            </CardContent>
          </Card>
        )}
         {userMetrics.length === 0 && user && !isLoading && (
          <Card className="md:col-span-2 lg:col-span-3 xl:col-span-3 shadow-lg">
            <CardContent className="pt-6">
              <p className="text-muted-foreground text-center">No metrics available for your role or no data to display.</p>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
                <CardTitle>Ticket Volume Overview</CardTitle>
                <CardDescription>Created vs. Resolved tickets in the last 7 days.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setChartDateOffset(prev => prev - 1)}>
                    <ChevronLeft className="h-4 w-4" />
                    <span className="sr-only">Previous week</span>
                </Button>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setChartDateOffset(prev => prev + 1)} disabled={chartDateOffset === 0}>
                    <ChevronRight className="h-4 w-4" />
                    <span className="sr-only">Next week</span>
                </Button>
            </div>
          </CardHeader>
          <CardContent>
             {isLoading ? (
                <div className="h-[300px] flex items-center justify-center">
                    <Skeleton className="h-full w-full" />
                </div>
             ) : (
                <ChartContainer config={chartConfig} className="h-[300px] w-full">
                    <BarChart data={chartData} accessibilityLayer>
                        <CartesianGrid vertical={false} />
                        <XAxis
                            dataKey="date"
                            tickLine={false}
                            axisLine={false}
                            tickMargin={8}
                            tickFormatter={(value) => value.slice(0, 6)}
                        />
                         <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Legend />
                        <Bar dataKey="created" fill="var(--color-created)" radius={4} />
                        <Bar dataKey="resolved" fill="var(--color-resolved)" radius={4} />
                    </BarChart>
                </ChartContainer>
             )}
          </CardContent>
        </Card>
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest updates and important notifications.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
               {recentNotifications.length === 0 ? (
                <div className="text-center text-muted-foreground p-4 border-2 border-dashed rounded-md min-h-[150px] flex flex-col justify-center items-center">
                    <Bell className="mx-auto h-10 w-10 mb-2" />
                    <p>No recent activity to display.</p>
                </div>
               ) : (
                <div className="space-y-3">
                  {recentNotifications.map((notification) => (
                    <Link
                      key={notification.id}
                      href={notification.link || '#'}
                      className="block p-3 rounded-md hover:bg-muted/50 border"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-sm">{notification.title}</p>
                        {!notification.isRead && (
                          <div
                            className="w-2 h-2 bg-primary rounded-full shrink-0"
                            title="Unread"
                          ></div>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{notification.description}</p>
                      <p className="text-xs text-muted-foreground/80 mt-1">
                        {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                      </p>
                    </Link>
                  ))}
                </div>
               )}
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
          <CardContent className="p-0">
            {isLoading ? (
                <div className="p-6">
                    <Skeleton className="h-24 w-full" />
                </div>
            ) : myOpenTickets.length > 0 ? (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Ticket ID</TableHead>
                            <TableHead>Customer</TableHead>
                            <TableHead className="text-right">Reason</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {myOpenTickets.map((ticket) => (
                            <TableRow key={ticket.id}>
                                <TableCell>
                                    <Button variant="link" asChild className="p-0 h-auto">
                                        <Link href={`/app/tickets/${ticket.id}`} className="hover:underline">
                                            <Badge variant="default">{ticket.id}</Badge>
                                        </Link>
                                    </Button>
                                </TableCell>
                                <TableCell className="font-medium">{ticket.customerName}</TableCell>
                                <TableCell className="text-right">{ticket.reason}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            ) : (
                <div className="h-[150px] flex items-center justify-center text-center p-6">
                    <p className="text-muted-foreground">You have no open tickets assigned to you.</p>
                </div>
            )}
          </CardContent>
          <CardFooter className="border-t pt-4 mt-0">
             <Button variant="outline" className="w-full" asChild>
                <Link href="/app/overview">View Full Queue</Link>
            </Button>
          </CardFooter>
        </Card>
    </div>
  );
}

    
