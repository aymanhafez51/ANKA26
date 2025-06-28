'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { DateRange } from 'react-day-picker';
import { subDays, format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, orderBy, Timestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import type { Ticket, CustomerSatisfactionStatus } from '@/types';
import { cn } from '@/lib/utils';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Loader2, Calendar as CalendarIcon, Download, PieChart as PieChartIcon, Info } from 'lucide-react';

const COLORS = {
  Satisfied: 'hsl(var(--chart-2))', // Greenish
  'Not Satisfied': 'hsl(var(--destructive))', // Red
  'Not Reachable': 'hsl(var(--chart-4))', // Yellowish
  Unspecified: 'hsl(var(--muted))', // Grey
};

export default function ReportsPage() {
  const { toast } = useToast();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [date, setDate] = useState<DateRange | undefined>({
    from: subDays(new Date(), 30),
    to: new Date(),
  });

  useEffect(() => {
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    const q = query(
      ticketsCollectionRef,
      where('status', '==', 'Closed'),
      orderBy('closedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedTickets: Ticket[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        fetchedTickets.push({
          id: doc.id,
          ...data,
          createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : data.createdAt,
          closedAt: data.closedAt instanceof Timestamp ? data.closedAt.toDate().toISOString() : data.closedAt,
          resolvedAt: data.resolvedAt instanceof Timestamp ? data.resolvedAt.toDate().toISOString() : data.resolvedAt,
        } as Ticket);
      });
      setTickets(fetchedTickets);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching reports data: ", error);
      toast({ title: "Error", description: "Could not fetch reports data.", variant: "destructive" });
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [toast]);

  const filteredTickets = useMemo(() => {
    if (!date?.from || !date?.to) return tickets;
    const start = startOfDay(date.from);
    const end = endOfDay(date.to);
    return tickets.filter(ticket => {
      if (!ticket.closedAt) return false;
      const closedDate = new Date(ticket.closedAt);
      return isWithinInterval(closedDate, { start, end });
    });
  }, [tickets, date]);

  const feedbackMetrics = useMemo(() => {
    const counts: Record<CustomerSatisfactionStatus | 'Unspecified', number> = {
      'Satisfied': 0,
      'Not Satisfied': 0,
      'Not Reachable': 0,
      'Unspecified': 0,
       null: 0,
    };

    filteredTickets.forEach(ticket => {
      const satisfaction = ticket.customerSatisfaction || 'Unspecified';
      if (satisfaction in counts) {
        counts[satisfaction]++;
      } else {
        counts.Unspecified++;
      }
    });

    return Object.entries(counts)
      .filter(([key]) => key !== 'null' && counts[key as keyof typeof counts] > 0)
      .map(([name, value]) => ({
        name,
        value,
        fill: COLORS[name as keyof typeof COLORS],
      }));
  }, [filteredTickets]);

  const chartConfig = useMemo(() => {
    const config: any = {};
    feedbackMetrics.forEach(metric => {
      config[metric.name] = { label: metric.name, color: metric.fill };
    });
    return config;
  }, [feedbackMetrics]);


  const handleExportCSV = useCallback(() => {
    if (filteredTickets.length === 0) {
      toast({ title: 'No data to export', description: 'There are no tickets in the selected date range.' });
      return;
    }

    const headers = [
      'Ticket ID', 'Created At', 'Resolved At', 'Closed At',
      'Customer Name', 'Customer Phone', 'Reason', 'Category', 'Type',
      'Closer Feedback', 'Customer Satisfaction'
    ];

    const escapeCSV = (field: any): string => {
        if (field === null || field === undefined) return '""';
        const str = String(field);
        // If the string contains a comma, double quote, or newline, wrap it in double quotes.
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
            // Escape any existing double quotes by doubling them up.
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
        escapeCSV(ticket.closerFeedback),
        escapeCSV(ticket.customerSatisfaction),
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


  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Feedback & Export Reports</h1>
          <p className="text-muted-foreground">Analyze customer feedback for closed tickets and export data.</p>
        </div>
        <div className="flex items-center gap-2">
            <Popover>
                <PopoverTrigger asChild>
                <Button id="date" variant="outline" className={cn("w-[300px] justify-start text-left font-normal", !date && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date?.from ? (
                    date.to ? ( <> {format(date.from, "LLL dd, y")} - {format(date.to, "LLL dd, y")} </> ) : ( format(date.from, "LLL dd, y") )
                    ) : ( <span>Pick a date</span> )}
                </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={date?.from}
                    selected={date}
                    onSelect={setDate}
                    numberOfMonths={2}
                />
                </PopoverContent>
            </Popover>
            <Button onClick={handleExportCSV} disabled={isLoading || filteredTickets.length === 0}>
                <Download className="mr-2 h-4 w-4" /> Export to CSV
            </Button>
        </div>
      </div>

      <Card className="shadow-xl">
        <CardHeader>
          <CardTitle className="flex items-center"><PieChartIcon className="mr-2 h-5 w-5 text-primary" /> Customer Feedback Overview</CardTitle>
          <CardDescription>Breakdown of customer satisfaction for {filteredTickets.length} closed tickets in the selected date range.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center h-80">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
          ) : feedbackMetrics.length > 0 ? (
            <div className="h-80 w-full">
                <ChartContainer config={chartConfig} className="h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                        <Tooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                        <Pie
                            data={feedbackMetrics}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={120}
                            labelLine={false}
                            label={({ cx, cy, midAngle, innerRadius, outerRadius, percent, index }) => {
                                const RADIAN = Math.PI / 180;
                                const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
                                const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                const y = cy + radius * Math.sin(-midAngle * RADIAN);
                                return (
                                <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central">
                                    {`${(percent * 100).toFixed(0)}%`}
                                </text>
                                );
                            }}
                        >
                            {feedbackMetrics.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.fill} />
                            ))}
                        </Pie>
                        <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </ChartContainer>
            </div>
          ) : (
             <div className="flex flex-col items-center justify-center h-80 border-2 border-dashed rounded-md">
                <Info className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground text-lg">No Feedback Data Available</p>
                <p className="text-muted-foreground text-sm">There are no closed tickets with feedback in the selected date range.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
