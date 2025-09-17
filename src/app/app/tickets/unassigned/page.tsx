
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Info, Inbox } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, where, Timestamp } from 'firebase/firestore';
import type { Ticket } from '@/types';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

export default function UnassignedTicketsPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [unassignedTickets, setUnassignedTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    const q = query(
      ticketsCollectionRef, 
      where('assignedToUserId', '==', null),
      where('assignedToWorkgroupId', '==', null),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedTickets: Ticket[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        // Ensure status is not resolved or closed
        if (data.status !== 'Resolved' && data.status !== 'Closed') {
          let createdAtISO = new Date().toISOString(); 
          if (data.createdAt instanceof Timestamp) {
            createdAtISO = data.createdAt.toDate().toISOString();
          }
          fetchedTickets.push({ id: doc.id, ...data, createdAt: createdAtISO } as Ticket);
        }
      });
      setUnassignedTickets(fetchedTickets);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching unassigned tickets: ", error);
      toast({
        title: 'Error Fetching Tickets',
        description: 'Could not load unassigned tickets. Please try again.',
        variant: 'destructive',
      });
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [user, toast]);

  const showEmptyState = !isLoading && unassignedTickets.length === 0;

  return (
    <div className="flex flex-col gap-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Unassigned Tickets Pool</h1>
          <p className="text-muted-foreground">These open tickets are waiting for assignment.</p>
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
              <Inbox className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">No Unassigned Tickets</p>
              <p className="text-muted-foreground text-sm">All open tickets are currently assigned. Great job!</p>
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
                        <TableHead className="text-right hidden sm:table-cell">Created</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {unassignedTickets.map((ticket) => (
                        <TableRow key={ticket.id} className="bg-secondary/40 dark:bg-secondary/20">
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
                            <Badge variant="default">
                                {ticket.status}
                            </Badge>
                            </TableCell>
                            <TableCell>{ticket.createdByUserName || 'N/A'}</TableCell>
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
