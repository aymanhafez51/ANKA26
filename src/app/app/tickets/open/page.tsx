
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Info, FolderOpen } from 'lucide-react';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, where, Timestamp } from 'firebase/firestore';
import type { Ticket } from '@/types';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

export default function OpenTicketsPage() {
  const { toast } = useToast();
  const [openTickets, setOpenTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    
    // This query fetches all tickets that are not in a final state.
    // Firestore supports 'not-in' for up to 10 values.
    const q = query(
      ticketsCollectionRef, 
      where('status', 'not-in', ['Resolved', 'Closed']),
      orderBy('status'), // We need to order by the field we are filtering on for this query to work.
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
      setOpenTickets(fetchedTickets);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching open tickets: ", error);
      if (error.code === 'failed-precondition' && error.message.includes('index')) {
          toast({
            title: "Firestore Index Required",
            description: "The query for this page needs a composite index. Please create it in your Firebase Console, then refresh.",
            variant: "destructive",
            duration: 10000,
          });
      } else {
        toast({
          title: 'Error Fetching Tickets',
          description: 'Could not load open tickets. Please try again.',
          variant: 'destructive',
        });
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [toast]);
  
  const getAssignedToDisplay = (ticket: Ticket): string => {
    if (ticket.assignedToUserName) return ticket.assignedToUserName;
    if (ticket.assignedToWorkgroupId) return `Group: ${ticket.assignedToWorkgroupId}`;
    return 'Unassigned';
  };

  const showEmptyState = !isLoading && openTickets.length === 0;

  return (
    <div className="flex flex-col gap-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">All Open Tickets</h1>
          <p className="text-muted-foreground">A comprehensive view of all tickets not yet resolved or closed.</p>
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
              <FolderOpen className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">No Open Tickets Found</p>
              <p className="text-muted-foreground text-sm">All tickets are either resolved or closed. Great work!</p>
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
                        {openTickets.map((ticket) => (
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
                            <Badge variant={ticket.status === 'On Hold' ? 'secondary' : 'default'}>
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
