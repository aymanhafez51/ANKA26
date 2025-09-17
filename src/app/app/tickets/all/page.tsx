
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { DateRange } from 'react-day-picker';
import { addDays, format, isWithinInterval } from 'date-fns';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Search, Loader2, Info, Calendar as CalendarIcon, ListFilter } from 'lucide-react';

import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, Timestamp } from 'firebase/firestore';
import type { Ticket } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export default function AllTicketsPage() {
  const { toast } = useToast();
  const [allTickets, setAllTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [date, setDate] = useState<DateRange | undefined>({
    from: addDays(new Date(), -30),
    to: new Date(),
  });

  useEffect(() => {
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    const q = query(ticketsCollectionRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedTickets: Ticket[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        let createdAtISO = new Date().toISOString(); 
        if (data.createdAt instanceof Timestamp) {
          createdAtISO = data.createdAt.toDate().toISOString();
        }
        fetchedTickets.push({ id: doc.id, ...data, createdAt: createdAtISO } as Ticket);
      });

      setAllTickets(fetchedTickets);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching tickets: ", error);
      toast({
        title: 'Error Fetching Tickets',
        description: 'Could not load ticket data. Please try again.',
        variant: 'destructive',
      });
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [toast]);

  const filteredTickets = useMemo(() => {
    const lowercasedQuery = searchQuery.toLowerCase().trim();
    
    return allTickets.filter(ticket => {
      const inDateRange = date?.from && date?.to ? 
        isWithinInterval(new Date(ticket.createdAt), { start: date.from, end: date.to }) : true;

      const matchesSearch = lowercasedQuery === '' ? true :
        (ticket.customerPhone?.toLowerCase().includes(lowercasedQuery)) ||
        (ticket.orderNumber?.toLowerCase().includes(lowercasedQuery));
      
      return inDateRange && matchesSearch;
    });
  }, [allTickets, searchQuery, date]);
  
  const getAssignedToDisplay = (ticket: Ticket): string => {
    if (ticket.assignedToUserName) return ticket.assignedToUserName;
    if (ticket.assignedToWorkgroupId) return `Group: ${ticket.assignedToWorkgroupId}`;
    return 'Unassigned';
  };

  const showEmptyState = !isLoading && filteredTickets.length === 0;

  return (
    <div className="flex flex-col gap-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">All System Tickets</h1>
          <p className="text-muted-foreground">A comprehensive view of all tickets in the system.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              type="search" 
              placeholder="Search Phone or Order..." 
              className="pl-10 pr-4 h-10 w-full sm:w-64"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                id="date"
                variant={"outline"}
                className={cn(
                  "w-[300px] justify-start text-left font-normal",
                  !date && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {date?.from ? (
                  date.to ? (
                    <>
                      {format(date.from, "LLL dd, y")} -{" "}
                      {format(date.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(date.from, "LLL dd, y")
                  )
                ) : (
                  <span>Pick a date</span>
                )}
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
        </div>
      </div>

      <Card className="shadow-xl">
        <CardContent className="p-0">
          {isLoading ? (
             <div className="flex justify-center items-center h-60">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
          ) : showEmptyState ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md">
              <Info className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">No Tickets Found</p>
              <p className="text-muted-foreground text-sm">Your search or filter criteria did not return any results.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
                <Table>
                <TableHeader>
                    <TableRow>
                    <TableHead>Ticket ID</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead className="hidden md:table-cell">Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Creator</TableHead>
                    <TableHead>Assigned</TableHead>
                    <TableHead className="text-right hidden sm:table-cell">Created</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {filteredTickets.map((ticket) => (
                    <TableRow key={ticket.id}>
                        <TableCell>
                        <Button variant="link" asChild className="p-0 h-auto">
                            <Link href={`/app/tickets/${ticket.id}`}>
                            <Badge variant="default" className="font-semibold truncate hover:underline cursor-pointer">
                                {ticket.id}
                            </Badge>
                            </Link>
                        </Button>
                        </TableCell>
                        <TableCell className="font-medium">{ticket.customerName}</TableCell>
                        <TableCell className="hidden md:table-cell">{ticket.reason}</TableCell>
                        <TableCell>
                        <Badge variant={ticket.status === 'Resolved' || ticket.status === 'Closed' ? 'outline' : 'default'}>
                            {ticket.status}
                        </Badge>
                        </TableCell>
                         <TableCell>{ticket.createdByUserName || 'N/A'}</TableCell>
                        <TableCell>
                        <Badge variant="outline">{getAssignedToDisplay(ticket)}</Badge>
                        </TableCell>
                        <TableCell className="text-right hidden sm:table-cell">
                        {format(new Date(ticket.createdAt), 'dd MMM yy, HH:mm')}
                        </TableCell>
                    </TableRow>
                    ))}
                </TableBody>
                </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
