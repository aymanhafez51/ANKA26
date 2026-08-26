
'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { DateRange } from 'react-day-picker';
import { subDays, format, isWithinInterval, startOfDay, endOfDay, differenceInHours } from 'date-fns';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, orderBy, Timestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import type { Ticket, CTIMapping } from '@/types';
import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';
import { Loader2, Calendar as CalendarIcon, Download, PieChart as PieChartIcon, Info, BarChart2, FilterX, X as XIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const SATISFACTION_COLORS = {
  Satisfied: 'hsl(var(--chart-2))',
  'Not Satisfied': 'hsl(var(--destructive))',
  'Not Reachable': 'hsl(var(--chart-4))',
  Unspecified: 'hsl(var(--muted))',
};

type FilterState = {
    category: string | null;
    type: string | null;
    reason: string | null;
    slaStatus: string | null;
    customerSatisfaction: string | null;
    source: string | null;
    serviceProduct: string | null;
};

export default function ReportsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ctiMappings, setCtiMappings] = useState<CTIMapping[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'closed' | 'open' | 'all'>('closed');
  const [date, setDate] = useState<DateRange | undefined>({
    from: subDays(new Date(), 30),
    to: new Date(),
  });
  const [filters, setFilters] = useState<FilterState>({
    category: null,
    type: null,
    reason: null,
    slaStatus: null,
    customerSatisfaction: null,
    source: null,
    serviceProduct: null,
  });

  useEffect(() => {
    if (!user) return;
    setIsLoading(true);
    const ticketsRef = collection(db, 'tickets');
    
    let baseQuery = user.role === 'Owner' 
      ? ticketsRef 
      : query(ticketsRef, where('companyId', '==', user.companyId));

    let finalQuery: any = baseQuery;

    if (statusFilter === 'closed') {
        finalQuery = query(baseQuery as any, where('status', '==', 'Closed'), orderBy('closedAt', 'desc'));
    } else {
        finalQuery = query(baseQuery as any, orderBy('createdAt', 'desc'));
    }

    const unsubscribe = onSnapshot(finalQuery, (snapshot) => {
      let fetchedTickets: Ticket[] = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : data.createdAt,
          closedAt: data.closedAt instanceof Timestamp ? data.closedAt.toDate().toISOString() : data.closedAt,
          resolvedAt: data.resolvedAt instanceof Timestamp ? data.resolvedAt.toDate().toISOString() : data.resolvedAt,
        } as Ticket;
      });
      
      if (statusFilter === 'open') {
        fetchedTickets = fetchedTickets.filter(ticket => ticket.status !== 'Resolved' && ticket.status !== 'Closed');
      }

      setTickets(fetchedTickets);
      setIsLoading(false);
    }, async () => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'tickets', operation: 'list' }));
      setIsLoading(false);
    });

    const mappingsQuery = user.role === 'Owner' 
      ? collection(db, 'ctiMappings') 
      : query(collection(db, 'ctiMappings'), where('companyId', '==', user.companyId));

    const ctiUnsubscribe = onSnapshot(mappingsQuery, (snapshot) => {
        setCtiMappings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CTIMapping)));
    }, async () => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'ctiMappings', operation: 'list' }));
    });

    return () => {
        unsubscribe();
        ctiUnsubscribe();
    }
  }, [user, statusFilter]);

  const filteredTickets = useMemo(() => {
    if (!date?.from || !date?.to) return [];
    const start = startOfDay(date.from);
    const end = endOfDay(date.to);

    return tickets.filter(ticket => {
        let dateToFilter: Date | null = null;
        if (statusFilter === 'closed') {
            if (!ticket.closedAt) return false;
            dateToFilter = new Date(ticket.closedAt);
        } else {
            if (!ticket.createdAt) return false;
            dateToFilter = new Date(ticket.createdAt);
        }

        if (!isWithinInterval(dateToFilter, { start, end })) return false;

      const satisfaction = ticket.customerSatisfaction || 'Unspecified';
      if (filters.customerSatisfaction && satisfaction !== filters.customerSatisfaction) return false;

      if (filters.slaStatus) {
        const ticketSlaStatus = ticket.slaStatus === 'Breached' ? 'Breached' : 'Not Breached';
        if (ticketSlaStatus !== filters.slaStatus) return false;
      }
      
      if (filters.category && ticket.category !== filters.category) return false;
      if (filters.type && ticket.type !== filters.type) return false;
      if (filters.reason && ticket.reason !== filters.reason) return false;
      if (filters.source && ticket.source !== filters.source) return false;
      if (filters.serviceProduct && ticket.serviceProduct !== filters.serviceProduct) return false;

      return true;
    });
  }, [tickets, date, filters, statusFilter]);

  const handleFilterChange = (filterType: keyof FilterState, value: string) => {
    setFilters(prev => ({
      ...prev,
      [filterType]: prev[filterType] === value ? null : value,
    }));
  };
  
  const resetFilters = () => {
    setFilters({ category: null, type: null, reason: null, slaStatus: null, customerSatisfaction: null, source: null, serviceProduct: null });
  };
  
  const activeFilters = Object.entries(filters).filter(([, value]) => value !== null);

  const generateChartData = useCallback((
    targetKey: keyof Ticket,
    ticketsData: Ticket[],
  ) => {
    const counts = ticketsData.reduce((acc, ticket) => {
      const value = ticket[targetKey] as string;
      if (value) {
        acc[value] = (acc[value] || 0) + 1;
      }
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, []);

  const resolutionTimeData = useMemo(() => {
    const buckets = {
      '0-24 Hours': 0,
      '24-48 Hours': 0,
      '48-72 Hours': 0,
      '72+ Hours': 0,
    };

    filteredTickets.forEach(ticket => {
      if (ticket.status === 'Closed' && ticket.createdAt && ticket.closedAt) {
        const resolutionHours = differenceInHours(new Date(ticket.closedAt), new Date(ticket.createdAt));
        if (resolutionHours <= 24) buckets['0-24 Hours']++;
        else if (resolutionHours <= 48) buckets['24-48 Hours']++;
        else if (resolutionHours <= 72) buckets['48-72 Hours']++;
        else buckets['72+ Hours']++;
      }
    });

    return Object.entries(buckets).map(([name, count]) => ({ name, count }));
  }, [filteredTickets]);


  const satisfactionData = useMemo(() => {
    const counts = filteredTickets.reduce((acc, ticket) => {
        const status = ticket.customerSatisfaction || 'Unspecified';
        acc[status] = (acc[status] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    return Object.entries(counts)
        .filter(([name, value]) => value > 0)
        .map(([name, value]) => ({
            name,
            value,
            fill: SATISFACTION_COLORS[name as keyof typeof SATISFACTION_COLORS],
        }));
  }, [filteredTickets]);
  
  const slaData = useMemo(() => generateChartData('slaStatus', filteredTickets), [generateChartData, filteredTickets]);
  const categoryData = useMemo(() => generateChartData('category', filteredTickets), [generateChartData, filteredTickets]);
  const typeData = useMemo(() => generateChartData('type', filteredTickets), [generateChartData, filteredTickets]);
  const reasonData = useMemo(() => generateChartData('reason', filteredTickets), [generateChartData, filteredTickets]);
  const sourceData = useMemo(() => generateChartData('source', filteredTickets), [generateChartData, filteredTickets]);
  const serviceProductData = useMemo(() => generateChartData('serviceProduct', filteredTickets), [generateChartData, filteredTickets]);

  const barChartConfig = { count: { label: "Tickets", color: "hsl(var(--primary))" } };

  const handleExportCSV = useCallback(() => {
    if (filteredTickets.length === 0) return;
    const headers = ['Ticket ID', 'Created At', 'Resolved At', 'Closed At', 'Customer Name', 'Customer Phone', 'Reason', 'Category', 'Type', 'Source', 'Service/Product', 'Closer Feedback', 'Customer Satisfaction', 'SLA Status'];
    const escapeCSV = (field: any): string => {
        if (field === null || field === undefined) return '""';
        const str = String(field);
        if (str.includes(',') || str.includes('"') || str.includes('\n')) return `"${str.replace(/"/g, '""')}"`;
        return `"${str}"`;
    };
    const csvRows = [headers.join(',')];
    filteredTickets.forEach(ticket => {
      const row = [
        escapeCSV(ticket.id),
        escapeCSV(ticket.createdAt ? format(new Date(ticket.createdAt), 'yyyy-MM-dd HH:mm:ss') : 'N/A'),
        escapeCSV(ticket.resolvedAt ? format(new Date(ticket.resolvedAt), 'yyyy-MM-dd HH:mm:ss') : 'N/A'),
        escapeCSV(ticket.closedAt ? format(new Date(ticket.closedAt), 'yyyy-MM-dd HH:mm:ss') : 'N/A'),
        escapeCSV(ticket.customerName),
        escapeCSV(ticket.customerPhone),
        escapeCSV(ticket.reason),
        escapeCSV(ticket.category),
        escapeCSV(ticket.type),
        escapeCSV(ticket.source),
        escapeCSV(ticket.serviceProduct),
        escapeCSV(ticket.closerFeedback),
        escapeCSV(ticket.customerSatisfaction),
        escapeCSV(ticket.slaStatus),
      ];
      csvRows.push(row.join(','));
    });
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reports_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
    toast({ title: 'Export Successful', description: `${filteredTickets.length} records exported.` });
  }, [filteredTickets, toast]);

  const renderBarChart = (title: string, data: {name: string, count: number}[], filterKey: keyof FilterState | null, color: string) => (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center"><BarChart2 className="mr-2 h-5 w-5 text-primary" /> {title}</CardTitle>
         <CardDescription>{filterKey ? 'Click to filter.' : 'Breakdown for selected period.'}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center h-64"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>
        ) : data.length > 0 ? (
          <div className="h-64 w-full">
            <PieChart width={300} height={300}>
              <BarChart data={data} layout="vertical" margin={{ left: 20, right: 20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 10 }} />
                <Bar dataKey="count" radius={4} style={{ cursor: filterKey ? 'pointer' : 'default' }} onClick={(d) => filterKey && handleFilterChange(filterKey, d.name)}>
                  {data.map((entry, index) => <Cell key={`cell-${index}`} fill={color} opacity={!filterKey || !filters[filterKey] || filters[filterKey] === entry.name ? 1 : 0.4} />)}
                </Bar>
              </BarChart>
            </PieChart>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed rounded-md">
            <Info className="h-10 w-10 text-muted-foreground mb-3" /><p className="text-muted-foreground">No data.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Company Reports</h1>
          <p className="text-muted-foreground">Analyze trends and export data for your organization.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-[300px] justify-start text-left font-normal", !date && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date?.from ? (date.to ? (<> {format(date.from, "LLL dd, y")} - {format(date.to, "LLL dd, y")} </>) : (format(date.from, "LLL dd, y"))) : (<span>Pick a date</span>)}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end"><Calendar initialFocus mode="range" selected={date} onSelect={setDate} numberOfMonths={2} /></PopoverContent>
            </Popover>
            <Button onClick={handleExportCSV} disabled={isLoading || filteredTickets.length === 0}><Download className="mr-2 h-4 w-4" /> Export CSV</Button>
        </div>
      </div>
      
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-2">
                <Button variant={statusFilter === 'closed' ? 'default' : 'outline'} onClick={() => setStatusFilter('closed')}>Closed</Button>
                <Button variant={statusFilter === 'open' ? 'default' : 'outline'} onClick={() => setStatusFilter('open')}>Open</Button>
                <Button variant={statusFilter === 'all' ? 'default' : 'outline'} onClick={() => setStatusFilter('all')}>All</Button>
            </div>
            {activeFilters.length > 0 && (
                <Card className="flex-1"><CardHeader className="pb-2 pt-2"><CardTitle className="text-sm flex items-center gap-2"><FilterX className="h-4 w-4" /> Active Filters</CardTitle></CardHeader>
                    <CardContent className="flex flex-wrap gap-2 items-center pb-2">
                        {activeFilters.map(([key, value]) => (
                        <Badge key={key} variant="secondary" className="text-xs">
                            {key}: {value}<button onClick={() => handleFilterChange(key as keyof FilterState, value as string)} className="ml-2"><XIcon className="h-3 w-3" /></button>
                        </Badge>
                        ))}
                        <Button variant="ghost" size="sm" onClick={resetFilters}>Reset</Button>
                    </CardContent>
                </Card>
            )}
        </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="shadow-lg">
          <CardHeader><CardTitle>Customer Feedback</CardTitle></CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center items-center h-64"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>
            ) : satisfactionData.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={satisfactionData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} onClick={(data) => handleFilterChange('customerSatisfaction', data.name)}>
                        {satisfactionData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.fill} opacity={!filters.customerSatisfaction || filters.customerSatisfaction === entry.name ? 1 : 0.4}/>)}
                      </Pie>
                      <Legend />
                    </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (<div className="h-64 flex items-center justify-center"><p className="text-muted-foreground">No feedback data.</p></div>)}
          </CardContent>
        </Card>
        
        {renderBarChart("Resolution Time", resolutionTimeData, null, 'hsl(var(--chart-5))')}
        {renderBarChart("SLA Status", slaData, 'slaStatus', 'hsl(var(--chart-1))')}
        {renderBarChart("Category", categoryData, 'category', 'hsl(var(--chart-2))')}
        {renderBarChart("Type", typeData, 'type', 'hsl(var(--chart-3))')}
        {renderBarChart("Reason", reasonData, 'reason', 'hsl(var(--chart-4))')}
      </div>
    </div>
  );
}
