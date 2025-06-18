
'use client';

import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Search, TicketPlus, ListFilter, FolderOpen, Inbox } from 'lucide-react';
import type { User } from '@/types'; // Assuming User might be needed for auth context or future enhancements
import { useAuth } from '@/contexts/AuthContext';

interface MockTicket {
  id: string;
  customer: string;
  phone: string;
  category: string;
  reason: string;
  status: string;
  assignedTo: string;
  created: string;
}

const mockTicketsData: MockTicket[] = []; // Removed mock data

// Mock counts for the cards
const mockTotalOpenTickets = 0; // Updated to 0
const mockTotalUnassignedTickets = 0; // Updated to 0

export default function OverviewPage() {
  const { user } = useAuth(); // Example of using auth context if needed

  return (
    <div className="flex flex-col gap-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight font-headline">
          All System Open &amp; Assigned Tickets
        </h1>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input type="search" placeholder="Search by phone..." className="pl-10 pr-4 h-10 w-full sm:w-64 rounded-md shadow-sm" />
          </div>
          <Button asChild variant="outline">
            <Link href="/tickets/new">
              <TicketPlus className="mr-2 h-4 w-4" />
              Create Ticket
            </Link>
          </Button>
          <Button asChild>
            <Link href="/tickets/all">
              <ListFilter className="mr-2 h-4 w-4" />
              All Tickets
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
            <div className="text-3xl font-bold">{mockTotalOpenTickets}</div>
            <p className="text-xs text-muted-foreground pt-1">Currently active and pending</p>
          </CardContent>
        </Card>
        <Card className="shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Unassigned Tickets</CardTitle>
            <Inbox className="h-5 w-5 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{mockTotalUnassignedTickets}</div>
            <p className="text-xs text-muted-foreground pt-1">Waiting for assignment</p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-xl">
        <CardContent className="p-0"> {/* Remove default padding to make table flush */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[100px]">Ticket ID</TableHead>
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
              {mockTicketsData.map((ticket) => (
                <TableRow key={ticket.id}>
                  <TableCell>
                    <Badge variant="secondary" className="font-semibold">{ticket.id}</Badge>
                  </TableCell>
                  <TableCell className="font-medium">{ticket.customer}</TableCell>
                  <TableCell className="hidden md:table-cell">{ticket.phone}</TableCell>
                  <TableCell className="hidden lg:table-cell">{ticket.category}</TableCell>
                  <TableCell className="hidden lg:table-cell">{ticket.reason}</TableCell>
                  <TableCell>
                    <Badge 
                      variant={ticket.status === 'Assigned' ? 'default' : 'outline'}
                      className={ticket.status === 'Assigned' ? 'bg-primary/10 text-primary border-primary/50' : ''}
                    >
                      {ticket.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                     <Badge variant="outline">{ticket.assignedTo}</Badge>
                  </TableCell>
                  <TableCell className="text-right hidden sm:table-cell">{ticket.created}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {mockTicketsData.length === 0 && (
            <div className="p-6 text-center text-muted-foreground">
              No tickets to display.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
