
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Info, ListChecks, FolderOpen } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, where, Timestamp } from 'firebase/firestore';
import type { Ticket } from '@/types';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

export default function MyCreatedTicketsPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [myTickets, setMyTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'open' | 'all'>('open');

  useEffect(() => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    const q = query(
      ticketsCollectionRef, 
      where('createdByUserId', '==', user.id),
      orderBy('createdAt', 'desc')
    );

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
      setMyTickets(fetchedTickets);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching created tickets: ", error);
      toast({
        title: 'Error Fetching Tickets',
        description: 'Could not load your created tickets. Please try again.',
        variant: 'destructive',
      });
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [user, toast]);

  const filteredTickets = useMemo(() => {
    if (filter === 'open') {
      return myTickets.filter(ticket => ticket.status !== 'Resolved' && ticket.status !== 'Closed');
    }
    return myTickets;
  }, [myTickets, filter]);
  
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
          <h1 className="text-3xl font-bold tracking-tight font-headline">My Created Tickets</h1>
          <p className="text-muted-foreground">All tickets that you have registered in the system.</p>
        </div>
        <div className="flex items-center gap-2">
            <Button 
                variant={filter === 'open' ? 'default' : 'outline'}
                onClick={() => setFilter('open')}
            >
                <FolderOpen className="mr-2 h-4 w-4" />
                Open Tickets
            </Button>
            <Button 
                variant={filter === 'all' ? 'default' : 'outline'}
                onClick={() => setFilter('all')}
            >
                <ListChecks className="mr-2 h-4 w-4" />
                All My Tickets
            </Button>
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
              <p className="text-muted-foreground text-lg">
                {filter === 'open' ? 'No Open Tickets Found' : 'You have not created any tickets yet.'}
              </p>
              <p className="text-muted-foreground text-sm">
                {filter === 'open' ? 'All your created tickets are either resolved or closed.' : 'Newly created tickets will appear here.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                        <TableHead>Ticket ID</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Reason</TableHead>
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
                            <TableCell>{ticket.reason}</TableCell>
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
