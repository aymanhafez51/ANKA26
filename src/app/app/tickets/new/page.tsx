
'use client';

import React, { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { triageTicket, TriageTicketOutput } from '@/ai/flows/ticket-triage';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2, Save, Wand2, History, ExternalLink, ShieldAlert, Sparkles } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, serverTimestamp, doc, setDoc, query, orderBy, onSnapshot, where, getDocs, Timestamp, runTransaction } from 'firebase/firestore';
import type { Ticket, TicketAttachment, CTIMapping } from '@/types';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { format, addHours } from 'date-fns';
import { ref as storageRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const ticketFormSchema = z.object({
  customerName: z.string().min(1, 'Customer name is required'),
  customerPhone: z.string().min(1, 'Customer phone is required'),
  description: z.string().min(20, 'Description must be at least 20 characters'),
  category: z.string().min(1, 'Category is required'),
  type: z.string().min(1, 'Type is required'),
  reason: z.string().min(1, 'Reason is required'),
  orderNumber: z.string().optional(),
  articleNumber: z.string().optional(),
  source: z.string().min(1, 'Source is required'),
  serviceProduct: z.string().min(1, 'Service/Product is required'),
  address: z.string().optional(),
});

type TicketFormValues = z.infer<typeof ticketFormSchema>;

export default function CreateTicketPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<TriageTicketOutput | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [previousTickets, setPreviousTickets] = useState<Ticket[]>([]);
  
  const [sources, setSources] = useState<string[]>([]);
  const [serviceProducts, setServiceProducts] = useState<string[]>([]);
  const [ctiMappings, setCtiMappings] = useState<CTIMapping[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);

  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketFormSchema),
    defaultValues: {
      customerName: '', customerPhone: '', description: '',
      category: '', type: '', reason: '', orderNumber: '',
      articleNumber: '', source: '', serviceProduct: '', address: '',
    },
  });

  const phone = form.watch('customerPhone');

  useEffect(() => {
    if (!user) return;
    
    const filterByCompany = (q: any) => user.role === 'Owner' ? q : query(q, where('companyId', '==', user.companyId));

    const unsubSources = onSnapshot(filterByCompany(collection(db, 'ticketSources')), (s) => setSources(s.docs.map(d => d.data().name)));
    const unsubSP = onSnapshot(filterByCompany(collection(db, 'ticketServiceProducts')), (s) => setServiceProducts(s.docs.map(d => d.data().name)));
    const unsubCat = onSnapshot(filterByCompany(collection(db, 'ticketCategories')), (s) => setCategories(s.docs.map(d => d.data().name)));
    const unsubType = onSnapshot(filterByCompany(collection(db, 'ticketTypes')), (s) => setTypes(s.docs.map(d => d.data().name)));
    const unsubCTI = onSnapshot(filterByCompany(collection(db, 'ctiMappings')), (s) => setCtiMappings(s.docs.map(d => ({id: d.id, ...d.data()} as CTIMapping))));

    return () => { unsubSources(); unsubSP(); unsubCat(); unsubType(); unsubCTI(); };
  }, [user]);

  useEffect(() => {
    if (phone && phone.length > 5) {
      const q = query(collection(db, 'tickets'), where('customerPhone', '==', phone), where('companyId', '==', user?.companyId), orderBy('createdAt', 'desc'));
      getDocs(q).then(s => setPreviousTickets(s.docs.map(d => ({id: d.id, ...d.data()} as Ticket))));
    }
  }, [phone, user]);

  const handleAiTriage = async () => {
    const desc = form.getValues('description');
    if (desc.length < 20) return toast({ title: 'Short Description', variant: 'destructive' });
    setIsAiLoading(true);
    try {
      const res = await triageTicket({ description: desc, ctiMappings: ctiMappings.map(m => ({category: m.category, type: m.type, reason: m.reason})) });
      setAiSuggestions(res);
    } catch { toast({ title: 'AI Error', variant: 'destructive' }); }
    finally { setIsAiLoading(false); }
  };

  const createTicket = async (assignToMe: boolean) => {
    if (!user) return;
    setIsSubmitting(true);
    try {
      const data = form.getValues();
      let ticketId = '';
      await runTransaction(db, async (tx) => {
        const cRef = doc(db, 'counters', 'ticketCounter');
        const cDoc = await tx.get(cRef);
        const next = (cDoc.data()?.currentNumber || 0) + 1;
        tx.set(cRef, { currentNumber: next }, { merge: true });
        ticketId = `Ticket-${next.toString().padStart(5, '0')}`;
      });

      const attachments: TicketAttachment[] = [];
      for (const f of attachedFiles) {
        const path = `attachments/${ticketId}/${Date.now()}_${f.name}`;
        const sRef = storageRef(storage, path);
        const snap = await uploadBytesResumable(sRef, f);
        const url = await getDownloadURL(snap.ref);
        attachments.push({ id: crypto.randomUUID(), name: f.name, type: f.type, size: f.size, downloadURL: url, storagePath: path, uploadedAt: new Date().toISOString() });
      }

      const mapping = ctiMappings.find(m => m.reason === data.reason && m.category === data.category && m.type === data.type);
      const slaDue = mapping?.slaDurationHours ? Timestamp.fromDate(addHours(new Date(), mapping.slaDurationHours)) : null;

      const ticketRef = doc(db, 'tickets', ticketId);
      const ticketData = {
        ...data,
        companyId: user.companyId || 'global',
        attachments,
        createdByUserId: user.id,
        createdByUserName: user.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        status: 'Open',
        priority: 'Medium',
        slaDueDate: slaDue,
        slaStatus: slaDue ? 'On Track' : null,
        assignedToUserId: assignToMe ? user.id : null,
        assignedToUserName: assignToMe ? user.name : null,
      };

      setDoc(ticketRef, ticketData)
        .catch(async (serverError) => {
          const permissionError = new FirestorePermissionError({
            path: ticketRef.path,
            operation: 'create',
            requestResourceData: ticketData,
          });
          errorEmitter.emit('permission-error', permissionError);
        });

      toast({ title: 'Ticket Created', description: `ID: ${ticketId}` });
      form.reset();
      setAttachedFiles([]);
    } catch (e: any) { 
      // Error handling for generic errors or transaction failures
      toast({ title: 'Error', description: e.message, variant: 'destructive' }); 
    }
    finally { setIsSubmitting(false); }
  };

  return (
    <div className="py-8 space-y-6">
      <h1 className="text-3xl font-bold">New Ticket</h1>
      <form className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card><CardHeader><CardTitle>Customer Info</CardTitle></CardHeader><CardContent className="space-y-4">
            <Input {...form.register('customerName')} placeholder="Customer Name" />
            <Input {...form.register('customerPhone')} placeholder="Phone" />
          </CardContent></Card>
          
          <Card><CardHeader className="flex flex-row justify-between items-center">
            <CardTitle>Description</CardTitle>
            <Button type="button" size="sm" onClick={handleAiTriage} disabled={isAiLoading}>{isAiLoading ? <Loader2 className="animate-spin" /> : <Wand2 />} AI Assist</Button>
          </CardHeader><CardContent className="space-y-4">
            <Textarea {...form.register('description')} rows={5} />
            {aiSuggestions && (
                <div className="p-4 bg-primary/5 rounded border border-primary/20 space-y-2">
                    <p className="text-sm font-bold">AI Suggests: {aiSuggestions.category} > {aiSuggestions.type} > {aiSuggestions.reason}</p>
                    <Button type="button" size="sm" onClick={() => {
                        form.setValue('category', aiSuggestions.category);
                        form.setValue('type', aiSuggestions.type);
                        form.setValue('reason', aiSuggestions.reason);
                        form.setValue('description', aiSuggestions.rewrittenDescription);
                        setAiSuggestions(null);
                    }}>Apply Suggestions</Button>
                </div>
            )}
            <div className="grid grid-cols-2 gap-4">
                <Controller name="category" control={form.control} render={({field}) => (
                    <Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger><SelectContent>{categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
                )} />
                <Controller name="type" control={form.control} render={({field}) => (
                    <Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Type" /></SelectTrigger><SelectContent>{types.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
                )} />
            </div>
            <Controller name="reason" control={form.control} render={({field}) => (
                <Select onValueChange={field.onChange} value={field.value}><SelectTrigger><SelectValue placeholder="Reason" /></SelectTrigger><SelectContent>{[...new Set(ctiMappings.map(m => m.reason))].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>
            )} />
          </CardContent></Card>
        </div>

        <div className="space-y-6">
            <Card><CardHeader><CardTitle>Previous Tickets</CardTitle></CardHeader><CardContent>
                {previousTickets.length === 0 ? <p className="text-muted-foreground text-sm">No history for this phone.</p> : (
                    <div className="space-y-2">{previousTickets.slice(0, 3).map(t => (
                        <Link key={t.id} href={`/app/tickets/${t.id}`} className="block p-2 border rounded text-xs hover:bg-muted">{t.id} - {t.status}</Link>
                    ))}</div>
                )}
            </CardContent></Card>
        </div>
      </form>
      <div className="flex justify-end gap-2 border-t pt-6">
          <Button variant="outline" onClick={() => createTicket(false)} disabled={isSubmitting}>Register</Button>
          <Button onClick={() => createTicket(true)} disabled={isSubmitting}>Register & Assign to Me</Button>
      </div>
    </div>
  );
}
