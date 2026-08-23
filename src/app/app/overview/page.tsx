'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Search, TicketPlus, FolderOpen, Inbox, Loader2, Info, User as UserIcon, Users as UsersIcon, Globe, AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, Timestamp, where } from 'firebase/firestore';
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
  const [indexError, setIndexError] = useState(false);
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
    setIndexError(false);
    const ticketsRef = collection(db, 'tickets');
    
    // Multi-tenancy filter
    const q = user.role === 'Owner'
      ? query(ticketsRef, orderBy('createdAt', 'desc'))
      : query(ticketsRef, where('companyId', '==', user.companyId), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedTickets: Ticket[] = [];
      let openCount = 0;
      let unassignedCount = 0;
      let mineCount = 0;
      let myGroupCount = 0;

      snapshot.forEach((doc) => {
        const data = doc.data();
        let createdAtISO = new Date().toISOString(); 

        if (data.createdAt instanceof Timestamp) {
          createdAtISO = data.createdAt.toDate().toISOString();
        }
        
        const ticket = { id: doc.id, ...data, createdAt: createdAtISO } as Ticket;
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
      console.error("Error fetching tickets:", error);
      if (error.code === 'failed-precondition' && error.message.includes('index')) {
        setIndexError(true);
        toast({
          title: "Database Index Required",
          description: "Database optimization is currently building an index for this view. Please wait a moment.",
          variant: "destructive",
        });
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [user, toast]);
  
  const handleFilterToggle = (filter: FilterType) => {
    setActiveFilters(prev => {
        const newFilters = new Set(prev);
        if (newFilters.has(filter)) newFilters.delete(filter);
        else newFilters.add(filter);
        return newFilters;
    });
  };

  const filteredTickets = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return tickets.filter(t => {
      const matchesSearch = q === '' || t.customerPhone?.toLowerCase().includes(q) || t.orderNumber?.toLowerCase().includes(q) || t.id.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (activeFilters.size === 0) return true;
      const checks = {
          isOpen: t.status !== 'Resolved' && t.status !== 'Closed',
          isUnassigned: !t.assignedToUserId && !t.assignedToWorkgroupId,
          isMine: t.assignedToUserId === user?.id,
          isMyGroup: !!user?.workgroup && t.assignedToWorkgroupId === user.workgroup,
      };
      return Array.from(activeFilters).every(f => checks[f]);
    });
  }, [searchQuery, tickets, activeFilters, user]);

  const filterCards = [
    { title: 'All Tickets', metric: null, icon: Globe, filter: null },
    { title: 'Open Tickets', metric: 'totalOpen' as const, icon: FolderOpen, filter: 'isOpen' as FilterType },
    { title: 'Unassigned', metric: 'totalUnassigned' as const, icon: Inbox, filter: 'isUnassigned' as FilterType },
    { title: 'Assigned To Me', metric: 'totalMine' as const, icon: UserIcon, filter: 'isMine' as FilterType },
    ...(user?.workgroup ? [{ title: 'Assigned To My Group', metric: 'totalMyGroup' as const, icon: UsersIcon, filter: 'isMyGroup' as FilterType }] : []),
  ];

  return (
    <div className="flex flex-col gap-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight font-headline text-primary">Overview</h1>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search..." className="pl-10 w-full sm:w-64" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
          </div>
          {user?.role !== 'Owner' && (
            <Button asChild variant="outline"><Link href="/app/tickets/new"><TicketPlus className="mr-2 h-4 w-4" /> Create Ticket</Link></Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        {filterCards.map(({ title, metric, icon: Icon, filter }) => (
            <motion.div key={title} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Card className={cn('shadow-lg cursor-pointer h-full border-2 transition-all', (filter && activeFilters.has(filter)) || (!filter && activeFilters.size === 0) ? 'border-primary bg-primary/5' : 'border-transparent')} onClick={() => filter ? handleFilterToggle(filter) : setActiveFilters(new Set())}>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">{title}</CardTitle>
                        <Icon className={cn("h-5 w-5", (filter && activeFilters.has(filter)) || (!filter && activeFilters.size === 0) ? "text-primary" : "text-muted-foreground")} />
                    </CardHeader>
                    <CardContent>
                        {metric !== null ? <div className="text-3xl font-bold">{isLoading ? '...' : metrics[metric]}</div> : <div className="text-sm text-muted-foreground pt-2">All company activity</div>}
                    </CardContent>
                </Card>
            </motion.div>
        ))}
      </div>

      <Card className="shadow-xl">
        <CardHeader><CardTitle>Tickets Pool ({filteredTickets.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-10 flex justify-center"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
          ) : indexError ? (
            <div className="flex flex-col items-center justify-center p-20 border-t bg-destructive/5 text-destructive">
              <AlertCircle className="h-12 w-12 mb-4" />
              <p className="text-lg font-semibold">Indexing Required</p>
              <p className="text-sm text-center max-w-md">Firestore is currently building a composite index for company-specific ticket views. This view will be available shortly.</p>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="p-20 text-center text-muted-foreground"><Info className="mx-auto mb-4 h-10 w-10 opacity-20" /><p>No tickets found matching current view.</p></div>
          ) : (
            <Table>
                <TableHeader>
                    <TableRow>
                    <TableHead>Ticket ID</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Assigned</TableHead>
                    <TableHead className="text-right">Created</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {filteredTickets.map((t) => (
                    <TableRow key={t.id} onClick={() => router.push(`/app/tickets/${t.id}`)} className="cursor-pointer hover:bg-muted/50">
                        <TableCell><Badge variant="default">{t.id}</Badge></TableCell>
                        <TableCell className="font-medium">{t.customerName}</TableCell>
                        <TableCell><Badge variant="outline">{t.status}</Badge></TableCell>
                        <TableCell>{t.assignedToUserName || t.assignedToWorkgroupId || 'Unassigned'}</TableCell>
                        <TableCell className="text-right">{format(new Date(t.createdAt), 'dd MMM yy')}</TableCell>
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