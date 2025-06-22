
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { PlusCircle, Edit, Trash2, Loader2, Info, Settings } from 'lucide-react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { db } from '@/lib/firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp, Timestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import type { CTIMapping } from '@/types';
import { MOCK_WORKGROUPS } from '@/config/site';

const ctiMappingSchema = z.object({
  reason: z.string().min(1, 'Reason is required.'),
  category: z.string().min(1, 'Category is required.'),
  type: z.string().min(1, 'Type is required.'),
  defaultWorkgroupId: z.string().optional().nullable(),
  slaDurationHours: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
    z.number().positive('SLA must be a positive number.').optional().nullable()
  ),
  breachEscalationEmail: z.string().email('Invalid email address.').optional().nullable().or(z.literal('')),
});

type CTIMappingFormValues = z.infer<typeof ctiMappingSchema>;

export default function CTIMappingsPage() {
  const { toast } = useToast();
  const [mappings, setMappings] = useState<CTIMapping[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingMapping, setEditingMapping] = useState<CTIMapping | null>(null);
  const [mappingToDelete, setMappingToDelete] = useState<CTIMapping | null>(null);

  const [categories, setCategories] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [workgroups, setWorkgroups] = useState<string[]>([]);

  const form = useForm<CTIMappingFormValues>({
    resolver: zodResolver(ctiMappingSchema),
    defaultValues: {
      reason: '',
      category: '',
      type: '',
      defaultWorkgroupId: null,
      slaDurationHours: null,
      breachEscalationEmail: null,
    },
  });

  useEffect(() => {
    setIsLoading(true);
    const mappingsCollectionRef = collection(db, 'ctiMappings');
    const q = query(mappingsCollectionRef, orderBy('reason', 'asc'));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedMappings: CTIMapping[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        fetchedMappings.push({
          id: doc.id,
          reason: data.reason,
          category: data.category,
          type: data.type,
          defaultWorkgroupId: data.defaultWorkgroupId,
          slaDurationHours: data.slaDurationHours,
          breachEscalationEmail: data.breachEscalationEmail,
          createdAt: data.createdAt, // Keep if needed for display
        });
      });
      setMappings(fetchedMappings);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching CTI mappings: ", error);
      toast({
        title: 'Error Fetching Mappings',
        description: 'Could not load CTI mappings. Please try again.',
        variant: 'destructive',
      });
      setIsLoading(false);
    });

    const catUnsubscribe = onSnapshot(query(collection(db, 'ticketCategories'), orderBy('name', 'asc')), (snapshot) => {
      setCategories(snapshot.docs.map(doc => doc.data().name));
    }, (error) => {
      console.error("Error fetching ticket categories:", error);
      toast({ title: "Error", description: "Could not fetch ticket categories.", variant: "destructive" });
    });
    
    const typeUnsubscribe = onSnapshot(query(collection(db, 'ticketTypes'), orderBy('name', 'asc')), (snapshot) => {
      setTypes(snapshot.docs.map(doc => doc.data().name));
    }, (error) => {
      console.error("Error fetching ticket types:", error);
      toast({ title: "Error", description: "Could not fetch ticket types.", variant: "destructive" });
    });

    const workgroupUnsubscribe = onSnapshot(query(collection(db, 'workgroups'), orderBy('name', 'asc')), (snapshot) => {
      setWorkgroups(snapshot.docs.map(doc => doc.data().name));
    }, (error) => {
      console.error("Error fetching workgroups:", error);
      toast({ title: "Error", description: "Could not fetch workgroups.", variant: "destructive" });
    });

    return () => {
      unsubscribe();
      catUnsubscribe();
      typeUnsubscribe();
      workgroupUnsubscribe();
    }
  }, [toast]);

  const handleOpenDialog = (mapping: CTIMapping | null = null) => {
    setEditingMapping(mapping);
    if (mapping) {
      form.reset({
        reason: mapping.reason,
        category: mapping.category,
        type: mapping.type,
        defaultWorkgroupId: mapping.defaultWorkgroupId || null,
        slaDurationHours: mapping.slaDurationHours || null,
        breachEscalationEmail: mapping.breachEscalationEmail || null,
      });
    } else {
      form.reset({
        reason: '', category: '', type: '',
        defaultWorkgroupId: null, slaDurationHours: null, breachEscalationEmail: null
      });
    }
    setIsDialogOpen(true);
  };

  const onSubmit = async (data: CTIMappingFormValues) => {
    setIsSubmitting(true);
    try {
      const submissionData: Omit<CTIMapping, 'id' | 'createdAt' | 'updatedAt'> & { updatedAt: any, createdAt?: any } = {
        ...data,
        defaultWorkgroupId: data.defaultWorkgroupId || null,
        slaDurationHours: data.slaDurationHours || null,
        breachEscalationEmail: data.breachEscalationEmail || null,
        updatedAt: serverTimestamp(),
      };

      if (editingMapping) {
        const mappingDocRef = doc(db, 'ctiMappings', editingMapping.id);
        await updateDoc(mappingDocRef, submissionData);
        toast({ title: 'Mapping Updated', description: `Mapping for "${data.reason}" has been updated.` });
      } else {
        submissionData.createdAt = serverTimestamp();
        await addDoc(collection(db, 'ctiMappings'), submissionData);
        toast({ title: 'Mapping Added', description: `New mapping for "${data.reason}" has been added.` });
      }
      setIsDialogOpen(false);
      form.reset();
    } catch (error) {
      console.error('Error saving CTI mapping:', error);
      toast({
        title: 'Save Failed',
        description: 'Could not save CTI mapping. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMapping = async () => {
    if (!mappingToDelete) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, 'ctiMappings', mappingToDelete.id));
      toast({ title: 'Mapping Deleted', description: `Mapping for "${mappingToDelete.reason}" has been deleted.` });
      setMappingToDelete(null);
    } catch (error) {
      console.error('Error deleting CTI mapping:', error);
      toast({
        title: 'Deletion Failed',
        description: 'Could not delete mapping. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">CTI Mappings & Reason SLAs</h1>
          <p className="text-muted-foreground">Manage ticket category, type, reason mappings, their specific SLA durations, and breach escalation emails.</p>
        </div>
        <Button onClick={() => handleOpenDialog()} size="lg">
          <PlusCircle className="mr-2 h-5 w-5" /> Add New Mapping
        </Button>
      </div>

      <Card className="shadow-xl">
        <CardHeader>
          <CardTitle>Current Mappings ({mappings.length})</CardTitle>
          <CardDescription>Define ticket reasons, CTI properties, SLA overrides, and escalation emails from Firestore.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center h-60">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
          ) : mappings.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md">
              <Settings className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">No CTI mappings found.</p>
              <p className="text-muted-foreground text-sm">Click "Add New Mapping" to create one.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reason</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Default Workgroup</TableHead>
                    <TableHead>SLA (Hours)</TableHead>
                    <TableHead>Escalation Email</TableHead>
                    <TableHead className="text-right w-[100px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mappings.map((mapping) => (
                    <TableRow key={mapping.id}>
                      <TableCell className="font-medium">{mapping.reason}</TableCell>
                      <TableCell>{mapping.category}</TableCell>
                      <TableCell>{mapping.type}</TableCell>
                      <TableCell>{mapping.defaultWorkgroupId || 'N/A'}</TableCell>
                      <TableCell>{mapping.slaDurationHours || 'N/A'}</TableCell>
                      <TableCell>{mapping.breachEscalationEmail || 'N/A'}</TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button variant="ghost" size="icon" title="Edit Mapping" className="h-8 w-8" onClick={() => handleOpenDialog(mapping)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" title="Delete Mapping" className="text-destructive hover:text-destructive h-8 w-8" onClick={() => setMappingToDelete(mapping)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This action will permanently delete the CTI mapping for reason "{mappingToDelete?.reason}". This cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel onClick={() => setMappingToDelete(null)}>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={handleDeleteMapping} className="bg-destructive hover:bg-destructive/90">
                                Delete Mapping
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={(open) => {
          if (!open) {
            form.reset(); // Reset form when dialog is closed
            setEditingMapping(null);
          }
          setIsDialogOpen(open);
        }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingMapping ? 'Edit Mapping' : 'Add New Mapping'}</DialogTitle>
            <DialogDescription>
              {editingMapping ? 'Update the details for this CTI mapping.' : 'Define a new reason, its CTI association, SLA duration, and escalation email.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
            <div>
              <Label htmlFor="reason">Reason</Label>
              <Input id="reason" {...form.register('reason')} placeholder="e.g., Item Damaged on Arrival" />
              {form.formState.errors.reason && <p className="text-sm text-destructive mt-1">{form.formState.errors.reason.message}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="category">Category</Label>
                <Controller
                  name="category"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <SelectTrigger id="category"><SelectValue placeholder="Select a category" /></SelectTrigger>
                      <SelectContent>
                        {categories.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.category && <p className="text-sm text-destructive mt-1">{form.formState.errors.category.message}</p>}
              </div>
              <div>
                <Label htmlFor="type">Type</Label>
                <Controller
                  name="type"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <SelectTrigger id="type"><SelectValue placeholder="Select a type" /></SelectTrigger>
                      <SelectContent>
                        {types.map(typeVal => <SelectItem key={typeVal} value={typeVal}>{typeVal}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.type && <p className="text-sm text-destructive mt-1">{form.formState.errors.type.message}</p>}
              </div>
            </div>

            <div>
              <Label htmlFor="defaultWorkgroupId">Default Workgroup (Optional)</Label>
              <Controller
                name="defaultWorkgroupId"
                control={form.control}
                render={({ field }) => (
                  <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'}>
                    <SelectTrigger id="defaultWorkgroupId"><SelectValue placeholder="-- No Default Workgroup --" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">-- No Default Workgroup --</SelectItem>
                      {workgroups.map(wg => <SelectItem key={wg} value={wg}>{wg}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div>
              <Label htmlFor="slaDurationHours">Reason-Specific SLA (Hours)</Label>
              <Input id="slaDurationHours" type="number" {...form.register('slaDurationHours')} placeholder="e.g., 8 (Overrides Cat/Type SLA)" />
              <p className="text-xs text-muted-foreground mt-1">Optional. If set, this duration overrides the general SLA for the ticket's category/type.</p>
              {form.formState.errors.slaDurationHours && <p className="text-sm text-destructive mt-1">{form.formState.errors.slaDurationHours.message}</p>}
            </div>

            <div>
              <Label htmlFor="breachEscalationEmail">Breach Escalation Email (Optional)</Label>
              <Input id="breachEscalationEmail" type="email" {...form.register('breachEscalationEmail')} placeholder="supervisor@example.com" />
               <p className="text-xs text-muted-foreground mt-1">Email address to notify if a ticket with this reason breaches its SLA.</p>
              {form.formState.errors.breachEscalationEmail && <p className="text-sm text-destructive mt-1">{form.formState.errors.breachEscalationEmail.message}</p>}
            </div>
            
            <DialogFooter className="pt-4">
              <DialogClose asChild>
                <Button type="button" variant="outline">Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (editingMapping ? 'Save Changes' : 'Save Mapping')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
