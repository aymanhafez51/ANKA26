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
import { collection, query, onSnapshot, where, Timestamp, orderBy } from 'firebase/firestore';
import type { Ticket } from '@/types';
import { format, isToday, subDays, addDays, startOfDay, endOfDay, addHours } from 'date-fns';
import { useNotifications } from '@/contexts/NotificationContext';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

export default function DashboardPage() {
  const { user } = useAuth();
  const { notifications } = useNotifications();
  const [isLoading, setIsLoading] = useState(true);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [chartDateOffset, setChartDateOffset] = useState(0);
  const [metrics, setMetrics] = useState({
    myActionableQueue: 0,
    totalOpenTickets: 0,
    ticketsClosedToday: 0,
    slaAtRisk: 0,
    overdueTickets: 0,
    unassignedTickets: 0,
  });

  useEffect(() => {
    if (!user) return;
    
    setIsLoading(true);
    const ticketsRef = collection(db, 'tickets');
    const q = user.role === 'Owner'
      ? query(ticketsRef)
      : query(ticketsRef, where('companyId', '==', user.companyId));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      let myQueue = 0, totalOpen = 0, closedToday = 0, slaRisk = 0, overdue = 0, unassigned = 0;
      const fetched: Ticket[] = [];
      const now = new Date();
      const oneHour = addHours(now, 1);

      snapshot.forEach((doc) => {
        const t = { id: doc.id, ...doc.data() } as Ticket;
        fetched.push(t);

        if (t.status !== 'Resolved' && t.status !== 'Closed') {
            totalOpen++;
            if (t.assignedToUserId === user.id) myQueue++;
            if (!t.assignedToUserId && !t.assignedToWorkgroupId) unassigned++;
            if (t.slaDueDate) {
              const due = new Date(t.slaDueDate);
              if (now > due) overdue++;
              else if (due < oneHour) slaRisk++;
            }
        }
        
        const end = t.closedAt || t.resolvedAt;
        if (end && (t.status === 'Closed' || t.status === 'Resolved')) {
          const date = end instanceof Timestamp ? end.toDate() : new Date(end);
          if (isToday(date)) closedToday++;
        }
      });
      
      setTickets(fetched);
      setMetrics({
        myActionableQueue: myQueue,
        totalOpenTickets: totalOpen,
        ticketsClosedToday: closedToday,
        slaAtRisk: slaRisk,
        overdueTickets: overdue,
        unassignedTickets: unassigned,
      });
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const chartData = useMemo(() => {
    const today = new Date();
    const endDate = addDays(today, chartDateOffset * 7);
    const range = Array.from({ length: 7 }).map((_, i) => format(subDays(endDate, i), 'MMM d')).reverse();
    const data = range.map(d => ({ date: d, created: 0, resolved: 0 }));
    const start = startOfDay(subDays(endDate, 6)), end = endOfDay(endDate);

    tickets.forEach(t => {
        const created = t.createdAt instanceof Timestamp ? t.createdAt.toDate() : new Date(t.createdAt);
        if (created >= start && created <= end) {
            const d = data.find(item => item.date === format(created, 'MMM d'));
            if (d) d.created++;
        }
        const resolved = (t.resolvedAt || t.closedAt) ? ( (t.resolvedAt || t.closedAt) instanceof Timestamp ? (t.resolvedAt || t.closedAt as any).toDate() : new Date(t.resolvedAt || t.closedAt as any) ) : null;
        if (resolved && resolved >= start && resolved <= end) {
            const d = data.find(item => item.date === format(resolved, 'MMM d'));
            if (d) d.resolved++;
        }
    });
    return data;
  }, [tickets, chartDateOffset]);

  const metricCards = [
    { title: 'My Actionable Queue', value: metrics.myActionableQueue, icon: ListFilter, color: 'text-primary', roles: ['Agent', 'Supervisor'], href: '/app/overview' },
    { title: 'Total Open Tickets', value: metrics.totalOpenTickets, icon: BarChartIcon, color: 'text-accent', roles: ['Supervisor', 'Admin', 'Owner'], href: '/app/tickets/open' },
    { title: 'Unassigned Tickets', value: metrics.unassignedTickets, icon: Inbox, color: 'text-orange-500', roles: ['Admin', 'Supervisor', 'Owner'], href: '/app/tickets/unassigned' },
    { title: 'Tickets Closed Today', value: metrics.ticketsClosedToday, icon: CheckCircle, color: 'text-green-500', roles: ['Agent', 'Supervisor', 'Admin', 'Owner'] },
    { title: 'SLA At Risk', value: metrics.slaAtRisk, icon: AlertTriangle, color: 'text-yellow-500', roles: ['Agent', 'Supervisor', 'Admin', 'Owner'] },
    { title: 'Overdue Tickets', value: metrics.overdueTickets, icon: Clock, color: 'text-destructive', roles: ['Supervisor', 'Admin', 'Owner'] },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-headline">Dashboard</h1>
          <p className="text-muted-foreground">{user?.name}, here's what's happening today.</p>
        </div>
        {user?.role !== 'Owner' && (
          <Button asChild size="lg"><Link href="/app/tickets/new"><TicketPlus className="mr-2 h-4 w-4" /> New Ticket</Link></Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
        {metricCards.filter(m => user && m.roles.includes(user.role)).map((m) => (
          <Link href={m.href || '#'} key={m.title} className={!m.href ? 'pointer-events-none' : ''}>
            <Card className="shadow-lg hover:shadow-xl transition-all">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">{m.title}</CardTitle>
                <m.icon className={`h-5 w-5 ${m.color}`} />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{isLoading ? <Loader2 className="animate-spin h-6 w-6" /> : m.value}</div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-lg">
          <CardHeader className="flex justify-between items-center">
            <div><CardTitle>Ticket Trends</CardTitle><CardDescription>Past 7 days volume</CardDescription></div>
            <div className="flex gap-1">
                <Button variant="outline" size="icon" onClick={() => setChartDateOffset(prev => prev - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                <Button variant="outline" size="icon" onClick={() => setChartDateOffset(prev => prev + 1)} disabled={chartDateOffset === 0}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{created: {label: 'Created', color: 'hsl(var(--primary))'}, resolved: {label: 'Resolved', color: 'hsl(var(--chart-2))'}}} className="h-[300px] w-full">
                <BarChart data={chartData}><CartesianGrid vertical={false} /><XAxis dataKey="date" /><YAxis allowDecimals={false} /><ChartTooltip content={<ChartTooltipContent />} /><Legend /><Bar dataKey="created" fill="var(--color-created)" radius={4} /><Bar dataKey="resolved" fill="var(--color-resolved)" radius={4} /></BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
        
        <Card className="shadow-lg">
          <CardHeader><CardTitle>Recent Activity</CardTitle><CardDescription>Notifications for you</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {notifications.slice(0, 5).map(n => (
                <Link key={n.id} href={n.link || '#'} className="block p-3 border rounded-md hover:bg-muted/50">
                    <div className="flex justify-between items-center"><p className="font-semibold text-sm">{n.title}</p>{!n.isRead && <div className="w-2 h-2 bg-primary rounded-full" />}</div>
                    <p className="text-xs text-muted-foreground truncate">{n.description}</p>
                </Link>
            ))}
            {notifications.length === 0 && <p className="text-center text-muted-foreground py-10">No recent activity.</p>}
            <Button variant="link" className="w-full" asChild><Link href="/app/notifications">View all</Link></Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
