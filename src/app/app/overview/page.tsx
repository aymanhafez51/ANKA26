
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Search, TicketPlus, FolderOpen, Inbox, Loader2, Info, User as UserIcon, Users as UsersIcon, Globe } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, Timestamp } from 'firebase/firestore';
import type { Ticket } from '@/types';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

export default function OverviewPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [totalOpenTickets, setTotalOpenTickets] = useState(0);
  const [totalUnassignedTickets, setTotalUnassignedTickets] = useState(0);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'mine' | 'queue'>('all');

  useEffect(() => {
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    const q = query(ticketsCollectionRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedTickets: Ticket[] = [];
      let openCount = 0;
      let unassignedCount = 0;

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        let createdAtISO = new Date().toISOString(); 

        if (data.createdAt instanceof Timestamp) {
          createdAtISO = data.createdAt.toDate().toISOString();
        } else if (typeof data.createdAt === 'string') {
          const parsedDate = new Date(data.createdAt);
          if (!isNaN(parsedDate.getTime())) {
            createdAtISO = parsedDate.toISOString();
          }
        } else if (data.createdAt && typeof data.createdAt.seconds === 'number' && typeof data.createdAt.nanoseconds === 'number') {
           createdAtISO = new Timestamp(data.createdAt.seconds, data.createdAt.nanoseconds).toDate().toISOString();
        }
        
        const ticket = {
          id: doc.id,
          ...data,
          createdAt: createdAtISO,
        } as Ticket;
        
        fetchedTickets.push(ticket);

        if (ticket.status !== 'Resolved' && ticket.status !== 'Closed') {
          openCount++;
        }
        if (!ticket.assignedToUserId && !ticket.assignedToWorkgroupId) {
          unassignedCount++;
        }
      });

      setTickets(fetchedTickets);
      setTotalOpenTickets(openCount);
      setTotalUnassignedTickets(unassignedCount);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching tickets: ", error);
      toast({
        title: 'Error Fetching Tickets',
        description: 'Could not load ticket data. Please try again later.',
        variant: 'destructive',
      });
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [toast]);
  
  const filteredTickets = useMemo(() => {
    const lowercasedQuery = searchQuery.toLowerCase().trim();
    
    return tickets.filter(ticket => {
      const matchesSearch = lowercasedQuery === '' ? true :
        (ticket.customerPhone?.toLowerCase().includes(lowercasedQuery)) ||
        (ticket.orderNumber?.toLowerCase().includes(lowercasedQuery)) ||
        (ticket.id.toLowerCase().includes(lowercasedQuery));

      if (!matchesSearch) return false;

      switch (filter) {
        case 'mine':
          return ticket.assignedToUserId === user?.id;
        case 'queue':
          return !!user?.workgroup && ticket.assignedToWorkgroupId === user.workgroup;
        case 'all':
        default:
          return true;
      }
    });
  }, [searchQuery, tickets, filter, user]);


  const getAssignedToDisplay = (ticket: Ticket): string => {
    if (ticket.assignedToUserName) {
      return ticket.assignedToUserName;
    }
    if (ticket.assignedToUserId) {
      return `User: ${ticket.assignedToUserId.substring(0,8)}...`;
    }
    if (ticket.assignedToWorkgroupId) {
      return `Group: ${ticket.assignedToWorkgroupId}`;
    }
    return 'Unassigned';
  };

  const showEmptyState = !isLoading && filteredTickets.length === 0;

  const pageTitles = {
    all: 'All System Tickets',
    mine: 'My Assigned Tickets',
    queue: 'My Workgroup Queue'
  };

  const canFilter = user && (user.role === 'Supervisor' || user.role === 'CSC Agent');

  return (
    <div className="flex flex-col gap-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight font-headline">
          {pageTitles[filter]}
        </h1>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              type="search" 
              placeholder="Search by Phone, Order, or ID..." 
              className="pl-10 pr-4 h-10 w-full sm:w-64 rounded-md shadow-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <Button asChild variant="outline">
            <Link href="/app/tickets/new">
              <TicketPlus className="mr-2 h-4 w-4" />
              Create Ticket
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Open Tickets</CardTitle>
            <FolderOpen className="h-5 w-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{isLoading ? <Loader2 className="h-7 w-7 animate-spin" /> : totalOpenTickets}</div>
            <p className="text-xs text-muted-foreground pt-1">Currently active and pending</p>
          </CardContent>
        </Card>
        <Card className="shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Unassigned Tickets</CardTitle>
            <Inbox className="h-5 w-5 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{isLoading ? <Loader2 className="h-7 w-7 animate-spin" /> : totalUnassignedTickets}</div>
            <p className="text-xs text-muted-foreground pt-1">Waiting for assignment</p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-xl">
        <CardHeader>
            {canFilter && (
                <div className="flex items-center gap-2 border-b pb-4 mb-4 flex-wrap">
                    <Button variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>
                        <Globe className="mr-2 h-4 w-4" /> All Tickets
                    </Button>
                    <Button variant={filter === 'mine' ? 'default' : 'outline'} onClick={() => setFilter('mine')}>
                        <UserIcon className="mr-2 h-4 w-4" /> My Tickets
                    </Button>
                    {user?.workgroup && (
                        <Button variant={filter === 'queue' ? 'default' : 'outline'} onClick={() => setFilter('queue')}>
                            <UsersIcon className="mr-2 h-4 w-4" /> My Queue
                        </Button>
                    )}
                </div>
            )}
            <CardTitle>Ticket List ({filteredTickets.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading && tickets.length === 0 ? (
             <div className="flex justify-center items-center h-60">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
          ) : showEmptyState ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md">
              <Info className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">{searchQuery ? 'No Tickets Found' : 'No tickets in this view.'}</p>
              <p className="text-muted-foreground text-sm">{searchQuery ? `Your search for "${searchQuery}" did not return any results.` : 'Try a different filter or create a new ticket.'}</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[100px] sm:w-auto">Ticket ID</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="hidden md:table-cell">Phone</TableHead>
                  <TableHead className="hidden lg:table-cell">Category</TableHead>
                  <TableHead className="hidden lg:table-cell">Reason</TableHead>
                  <TableHead>Status</TableHead>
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
                    <TableCell className="hidden md:table-cell">{ticket.customerPhone}</TableCell>
                    <TableCell className="hidden lg:table-cell">{ticket.category}</TableCell>
                    <TableCell className="hidden lg:table-cell">{ticket.reason}</TableCell>
                    <TableCell>
                       <Badge
                        variant={
                          ticket.status === 'Resolved' || ticket.status === 'Closed'
                            ? 'outline'
                            : ticket.status === 'On Hold'
                            ? 'secondary'
                            : 'default'
                        }
                        className={
                            ticket.status === 'Open' ? 'bg-primary/10 text-primary border-primary/50' :
                            ticket.status === 'On Hold' ? 'bg-yellow-500/20 text-yellow-700 border-yellow-500/50' :
                            ''
                        }
                      >
                        {ticket.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                       <Badge variant="outline">{getAssignedToDisplay(ticket)}</Badge>
                    </TableCell>
                    <TableCell className="text-right hidden sm:table-cell">
                      {ticket.createdAt ? format(new Date(ticket.createdAt), 'dd MMM yy, HH:mm') : 'N/A'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
