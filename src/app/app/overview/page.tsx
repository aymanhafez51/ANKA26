'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';

type FilterType = 'isOpen' | 'isUnassigned' | 'isMine' | 'isMyGroup';

export default function OverviewPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    totalOpen: 0,
    totalUnassigned: 0,
    totalMine: 0,
    totalMyGroup: 0,
  });
  
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilters, setActiveFilters] = useState<Set<FilterType>>(new Set());

  useEffect(() => {
    if (!user) return;
    setIsLoading(true);
    const ticketsCollectionRef = collection(db, 'tickets');
    const q = query(ticketsCollectionRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedTickets: Ticket[] = [];
      let openCount = 0;
      let unassignedCount = 0;
      let mineCount = 0;
      let myGroupCount = 0;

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
        const isOpen = ticket.status !== 'Resolved' && ticket.status !== 'Closed';

        if (isOpen) {
          openCount++;
          if (!ticket.assignedToUserId && !ticket.assignedToWorkgroupId) {
            unassignedCount++;
          }
          if (ticket.assignedToUserId === user.id) {
            mineCount++;
          }
          if (user.workgroup && ticket.assignedToWorkgroupId === user.workgroup) {
            myGroupCount++;
          }
        }
      });

      setTickets(fetchedTickets);
      setMetrics({
          totalOpen: openCount,
          totalUnassigned: unassignedCount,
          totalMine: mineCount,
          totalMyGroup: myGroupCount,
      });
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
  }, [toast, user]);
  
  const handleFilterToggle = (filter: FilterType) => {
    setActiveFilters(prev => {
        const newFilters = new Set(prev);
        if (newFilters.has(filter)) {
            newFilters.delete(filter);
        } else {
            newFilters.add(filter);
        }
        return newFilters;
    });
  };

  const clearFilters = () => {
    setActiveFilters(new Set());
  };
  
  const filteredTickets = useMemo(() => {
    const lowercasedQuery = searchQuery.toLowerCase().trim();
    
    return tickets.filter(ticket => {
      const matchesSearch = lowercasedQuery === '' ? true :
        (ticket.customerPhone?.toLowerCase().includes(lowercasedQuery)) ||
        (ticket.orderNumber?.toLowerCase().includes(lowercasedQuery)) ||
        (ticket.id.toLowerCase().includes(lowercasedQuery));

      if (!matchesSearch) return false;
      
      if (activeFilters.size === 0) return true;

      const checks = {
          isOpen: ticket.status !== 'Resolved' && ticket.status !== 'Closed',
          isUnassigned: !ticket.assignedToUserId && !ticket.assignedToWorkgroupId,
          isMine: ticket.assignedToUserId === user?.id,
          isMyGroup: !!user?.workgroup && ticket.assignedToWorkgroupId === user.workgroup,
      };
      
      return Array.from(activeFilters).every(filter => checks[filter]);
    });
  }, [searchQuery, tickets, activeFilters, user]);

  const pageTitle = useMemo(() => {
    if (activeFilters.size === 0) return 'All System Tickets';
    
    const titles = [];
    if(activeFilters.has('isOpen')) titles.push('Open');
    if(activeFilters.has('isMine')) titles.push('My');
    else if(activeFilters.has('isMyGroup')) titles.push('My Group\'s');
    
    if(activeFilters.has('isUnassigned')) titles.push('Unassigned');

    if (titles.length === 0) return 'Filtered Tickets';

    return `${titles.join(' & ')} Tickets`;

  }, [activeFilters]);


  const getAssignedToDisplay = (ticket: Ticket): string => {
    if (ticket.assignedToUserName) {
      return ticket.assignedToUserName;
    }
    if (ticket.assignedToWorkgroupId) {
      return `Group: ${ticket.assignedToWorkgroupId}`;
    }
    return 'Unassigned';
  };
  
  const filterCards: { title: string; metric: keyof typeof metrics | null; icon: React.ElementType; filter: FilterType | null }[] = [
    { title: 'All Tickets', metric: null, icon: Globe, filter: null },
    { title: 'Open Tickets', metric: 'totalOpen', icon: FolderOpen, filter: 'isOpen' },
    { title: 'Unassigned', metric: 'totalUnassigned', icon: Inbox, filter: 'isUnassigned' },
    { title: 'Assigned To Me', metric: 'totalMine', icon: UserIcon, filter: 'isMine' },
    ...(user?.workgroup ? [{ title: 'Assigned To My Group', metric: 'totalMyGroup', icon: UsersIcon, filter: 'isMyGroup' as FilterType }] : []),
  ];

  const showEmptyState = !isLoading && filteredTickets.length === 0;

  return (
    <div className="flex flex-col gap-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight font-headline text-primary">
          {pageTitle}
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
          {user && user.role !== 'Owner' && (
            <Button asChild variant="outline">
              <Link href="/app/tickets/new">
                <TicketPlus className="mr-2 h-4 w-4" />
                Create Ticket
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        {filterCards.map(({ title, metric, icon: Icon, filter }) => (
            <motion.div
                key={title}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="h-full"
            >
                <Card
                    className={cn(
                        'shadow-lg hover:shadow-xl transition-all cursor-pointer h-full border-2',
                        (filter && activeFilters.has(filter)) || (!filter && activeFilters.size === 0) 
                            ? 'border-primary bg-primary/5 ring-1 ring-primary' 
                            : 'border-transparent bg-card'
                    )}
                    onClick={() => filter ? handleFilterToggle(filter) : clearFilters()}
                >
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">{title}</CardTitle>
                        <Icon className={cn(
                            "h-5 w-5",
                            (filter && activeFilters.has(filter)) || (!filter && activeFilters.size === 0) ? "text-primary" : "text-muted-foreground"
                        )} />
                    </CardHeader>
                    <CardContent>
                        {metric !== null ? (
                            <div className="text-3xl font-bold">
                                {isLoading ? <Loader2 className="h-7 w-7 animate-spin" /> : metrics[metric]}
                            </div>
                        ) : (
                            <div className="text-sm text-muted-foreground pt-2">
                                Showing all activity
                            </div>
                        )}
                    </CardContent>
                </Card>
            </motion.div>
        ))}
      </div>

      <Card className="shadow-xl">
        <CardHeader>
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
              <p className="text-muted-foreground text-lg">{searchQuery || activeFilters.size > 0 ? 'No Tickets Found' : 'No tickets in this view.'}</p>
              <p className="text-muted-foreground text-sm">{searchQuery || activeFilters.size > 0 ? 'Your search or filters did not return any results.' : 'Try creating a new ticket.'}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
                <Table>
                <TableHeader>
                    <TableRow>
                    <TableHead className="w-[100px] sm:w-auto">Ticket ID</TableHead>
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
                    <TableRow 
                        key={ticket.id} 
                        onClick={() => router.push(`/app/tickets/${ticket.id}`)}
                        className="cursor-pointer hover:bg-muted/50 transition-colors"
                    >
                        <TableCell>
                        <Badge variant="default" className="font-semibold truncate">
                            {ticket.id}
                        </Badge>
                        </TableCell>
                        <TableCell className="font-medium">{ticket.customerName}</TableCell>
                        <TableCell className="hidden md:table-cell">
                            <span className="text-red-600 font-semibold">{ticket.reason}</span>
                        </TableCell>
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
                        <TableCell>{ticket.createdByUserName || 'N/A'}</TableCell>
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
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
