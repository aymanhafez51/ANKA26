

'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { DateRange } from 'react-day-picker';
import { subDays, format, isWithinInterval, startOfDay, endOfDay, differenceInHours } from 'date-fns';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, orderBy, Timestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import type { Ticket, CTIMapping } from '@/types';
import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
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
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    let q;

    if (statusFilter === 'closed') {
        q = query(ticketsCollectionRef, where('status', '==', 'Closed'), orderBy('closedAt', 'desc'));
    } else {
        q = query(ticketsCollectionRef, orderBy('createdAt', 'desc'));
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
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
    }, (error) => {
      console.error("Error fetching reports data: ", error);
      if (error.code === 'failed-precondition' && error.message.includes('index')) {
          toast({
            title: "Firestore Index Required",
            description: "The query for this filter needs a composite index. Please create it in your Firebase Console, then refresh.",
            variant: "destructive",
            duration: 10000,
          });
      } else {
        toast({ title: "Error", description: "Could not fetch reports data.", variant: "destructive" });
      }
      setIsLoading(false);
    });

    const ctiUnsubscribe = onSnapshot(collection(db, 'ctiMappings'), (snapshot) => {
        setCtiMappings(snapshot.docs.map(doc => doc.data() as CTIMapping));
    }, (error) => {
        console.error("Error fetching CTI mappings:", error);
        toast({ title: "Error", description: "Could not fetch CTI mappings.", variant: "destructive" });
    });

    return () => {
        unsubscribe();
        ctiUnsubscribe();
    }
  }, [toast, statusFilter]);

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
        if (resolutionHours <= 24) {
          buckets['0-24 Hours']++;
        } else if (resolutionHours <= 48) {
          buckets['24-48 Hours']++;
        } else if (resolutionHours <= 72) {
          buckets['48-72 Hours']++;
        } else {
          buckets['72+ Hours']++;
        }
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
    if (filteredTickets.length === 0) {
      toast({ title: 'No data to export', description: 'There are no tickets matching the current filters.' });
      return;
    }
    const headers = ['Ticket ID', 'Created At', 'Resolved At', 'Closed At', 'Customer Name', 'Customer Phone', 'Reason', 'Category', 'Type', 'Source', 'Service/Product', 'Closer Feedback', 'Customer Satisfaction', 'SLA Status'];
    const escapeCSV = (field: any): string => {
        if (field === null || field === undefined) return '""';
        const str = String(field);
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
            return `"${str.replace(/"/g, '""')}"`;
        }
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
    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `feedback_report_${format(new Date(), 'yyyy-MM-dd')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ title: 'Export Successful', description: `${filteredTickets.length} records exported.` });
  }, [filteredTickets, toast]);

  const renderBarChart = (title: string, data: {name: string, count: number}[], filterKey: keyof FilterState | null, color: string) => (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center"><BarChart2 className="mr-2 h-5 w-5 text-primary" /> {title}</CardTitle>
         <CardDescription>{filterKey ? 'Click a bar to filter results.' : 'Breakdown of tickets for the selected period.'}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center h-64"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>
        ) : data.length > 0 ? (
          <div className="h-64 w-full">
            <ChartContainer config={barChartConfig} className="h-full w-full">
              <BarChart data={data} layout="vertical" margin={{ left: 20, right: 20, bottom: 20 }} barCategoryGap="20%">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 12 }} interval={0}/>
                <Tooltip content={<ChartTooltipContent />} />
                <Bar dataKey="count" radius={4} style={{ cursor: filterKey ? 'pointer' : 'default' }} onClick={(d) => filterKey && handleFilterChange(filterKey, d.name)}>
                  {data.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={color} opacity={!filterKey || !filters[filterKey] || filters[filterKey] === entry.name ? 1 : 0.4} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed rounded-md">
            <Info className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No data for this chart.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );

  const renderColumnChart = (title: string, data: {name: string, count: number}[], filterKey: keyof FilterState, color: string) => (
    <Card className="shadow-xl">
      <CardHeader>
        <CardTitle className="flex items-center"><BarChart2 className="mr-2 h-5 w-5 text-primary" /> {title}</CardTitle>
        <CardDescription>Breakdown of tickets for the selected period. Click a bar to filter.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center h-80"><Loader2 className="h-12 w-12 animate-spin text-primary" /></div>
        ) : data.length > 0 ? (
          <div className="h-80 w-full">
            <ChartContainer config={barChartConfig} className="h-full w-full">
              <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} angle={-45} textAnchor="end" interval={0} height={80} />
                <YAxis allowDecimals={false} />
                <Tooltip content={<ChartTooltipContent />} />
                <Bar dataKey="count" radius={4} style={{ cursor: 'pointer' }} onClick={(d) => handleFilterChange(filterKey, d.name)}>
                    {data.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={color} opacity={!filters[filterKey] || filters[filterKey] === entry.name ? 1 : 0.4} />
                    ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-80 border-2 border-dashed rounded-md">
            <Info className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground text-lg">No data for this chart.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Ticket Analysis & Export Reports</h1>
          <p className="text-muted-foreground">Analyze ticket data, trends, and export for offline use.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
            <Popover>
              <PopoverTrigger asChild>
                <Button id="date" variant="outline" className={cn("w-[300px] justify-start text-left font-normal", !date && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date?.from ? (date.to ? (<> {format(date.from, "LLL dd, y")} - {format(date.to, "LLL dd, y")} </>) : (format(date.from, "LLL dd, y"))) : (<span>Pick a date</span>)}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end"><Calendar initialFocus mode="range" defaultMonth={date?.from} selected={date} onSelect={setDate} numberOfMonths={2} /></PopoverContent>
            </Popover>
            <Button onClick={handleExportCSV} disabled={isLoading || filteredTickets.length === 0}><Download className="mr-2 h-4 w-4" /> Export to CSV</Button>
        </div>
      </div>
      
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-2">
                <Button variant={statusFilter === 'closed' ? 'default' : 'outline'} onClick={() => setStatusFilter('closed')}>Closed Tickets</Button>
                <Button variant={statusFilter === 'open' ? 'default' : 'outline'} onClick={() => setStatusFilter('open')}>Open Tickets</Button>
                <Button variant={statusFilter === 'all' ? 'default' : 'outline'} onClick={() => setStatusFilter('all')}>All Tickets</Button>
            </div>
            {activeFilters.length > 0 && (
                <Card className="flex-1">
                    <CardHeader className="pb-2 pt-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <FilterX className="h-5 w-5" /> Active Filters ({activeFilters.length})
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-2 items-center pb-2">
                        {activeFilters.map(([key, value]) => (
                        <Badge key={key} variant="secondary" className="text-sm py-1 pl-3 pr-1">
                            <span className="font-normal mr-1">{key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}:</span>
                            <span className="font-semibold">{value}</span>
                            <button onClick={() => handleFilterChange(key as keyof FilterState, value as string)} className="ml-2 rounded-full hover:bg-muted p-0.5">
                                <XIcon className="h-3 w-3" />
                            </button>
                        </Badge>
                        ))}
                        <Button variant="ghost" size="sm" onClick={resetFilters} className="text-destructive hover:text-destructive">Reset All</Button>
                    </CardContent>
                </Card>
            )}
        </div>


      {renderColumnChart(`Tickets by Reason (${filteredTickets.length})`, reasonData, 'reason', 'hsl(var(--chart-4))')}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center"><PieChartIcon className="mr-2 h-5 w-5 text-primary" /> Customer Feedback</CardTitle>
            <CardDescription>Breakdown of customer satisfaction for {filteredTickets.length} tickets. Click a slice to filter.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center items-center h-64"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>
            ) : satisfactionData.length > 0 ? (
              <div className="h-64 w-full">
                <ChartContainer config={{}} className="h-full w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                      <Pie
                        data={satisfactionData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={100}
                        labelLine={false}
                        label={({ cx, cy, midAngle, innerRadius, outerRadius, percent, name }) => {
                          const RADIAN = Math.PI / 180;
                          const radius = innerRadius + (outerRadius - innerRadius) * 1.2;
                          const x = cx + radius * Math.cos(-midAngle * RADIAN);
                          const y = cy + radius * Math.sin(-midAngle * RADIAN);
                          return (
                            <text x={x} y={y} fill="hsl(var(--foreground))" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" className="text-xs">
                              {`${name} (${(percent * 100).toFixed(0)}%)`}
                            </text>
                          );
                        }}
                        style={{ cursor: 'pointer' }}
                        onClick={(data) => handleFilterChange('customerSatisfaction', data.name)}
                      >
                        {satisfactionData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.fill} opacity={!filters.customerSatisfaction || filters.customerSatisfaction === entry.name ? 1 : 0.4}/>)}
                      </Pie>
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed rounded-md">
                  <Info className="h-10 w-10 text-muted-foreground mb-3" />
                  <p className="text-muted-foreground">No Feedback Data</p>
              </div>
            )}
          </CardContent>
        </Card>
        
        {renderBarChart("Ticket Resolution Time", resolutionTimeData, null, 'hsl(var(--chart-5))')}
        {renderBarChart("Tickets by SLA Status", slaData, 'slaStatus', 'hsl(var(--chart-1))')}
        {renderBarChart("Tickets by Category", categoryData, 'category', 'hsl(var(--chart-2))')}
        {renderBarChart("Tickets by Type", typeData, 'type', 'hsl(var(--chart-3))')}
        {renderBarChart("Tickets by Source", sourceData, 'source', 'hsl(var(--chart-5))')}
        {renderBarChart("Tickets by Service/Product", serviceProductData, 'serviceProduct', 'hsl(var(--chart-1))')}
      </div>
    </div>
  );
}
