
'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { PlusCircle, Edit, Trash2, Loader2, Settings, Building2, Info } from 'lucide-react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { db, storage } from '@/lib/firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp, where, Timestamp, setDoc } from 'firebase/firestore';
import { ref, uploadString } from 'firebase/storage';
import { useToast } from '@/hooks/use-toast';
import type { CTIMapping, Company } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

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
  const { user } = useAuth();
  const { toast } = useToast();
  const [mappings, setMappings] = useState<CTIMapping[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingMapping, setEditingMapping] = useState<CTIMapping | null>(null);
  const [mappingToDelete, setMappingToDelete] = useState<CTIMapping | null>(null);

  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [categories, setCategories] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [workgroups, setWorkgroups] = useState<string[]>([]);

  const isOwner = user?.role === 'Owner';
  const effectiveCompanyId = isOwner ? selectedCompanyId : user?.companyId;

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
    if (!user) return;
    if (isOwner) {
      const unsub = onSnapshot(query(collection(db, 'companies'), orderBy('name', 'asc')), (snapshot) => {
        setCompanies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Company)));
      });
      return () => unsub();
    }
  }, [user, isOwner]);

  useEffect(() => {
    if (!user || (isOwner && !selectedCompanyId)) {
      setMappings([]);
      setCategories([]);
      setTypes([]);
      setWorkgroups([]);
      return;
    }

    setIsLoading(true);
    
    const filterByCompany = (colRef: any) => 
      query(colRef, where('companyId', '==', effectiveCompanyId), orderBy('name', 'asc'));

    const mappingsRef = collection(db, 'ctiMappings');
    const mappingsQuery = query(mappingsRef, where('companyId', '==', effectiveCompanyId), orderBy('reason', 'asc'));

    const unsubscribe = onSnapshot(mappingsQuery, (querySnapshot) => {
      const fetchedMappings: CTIMapping[] = querySnapshot.docs.map(doc => {
          const data = doc.data();
          return { 
            id: doc.id, 
            ...data,
            createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : data.createdAt,
            updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate().toISOString() : data.updatedAt,
          } as CTIMapping;
      });
      setMappings(fetchedMappings);
      setIsLoading(false);
    }, async (error) => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'ctiMappings', operation: 'list' }));
      setIsLoading(false);
    });

    const catUnsubscribe = onSnapshot(filterByCompany(collection(db, 'ticketCategories')), (snapshot) => {
      setCategories(snapshot.docs.map(doc => doc.data().name));
    }, async () => {
       errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'ticketCategories', operation: 'list' }));
    });
    
    const typeUnsubscribe = onSnapshot(filterByCompany(collection(db, 'ticketTypes')), (snapshot) => {
      setTypes(snapshot.docs.map(doc => doc.data().name));
    }, async () => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'ticketTypes', operation: 'list' }));
    });

    const workgroupUnsubscribe = onSnapshot(filterByCompany(collection(db, 'workgroups')), (snapshot) => {
      setWorkgroups(snapshot.docs.map(doc => doc.data().name));
    }, async () => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'workgroups', operation: 'list' }));
    });

    return () => {
      unsubscribe();
      catUnsubscribe();
      typeUnsubscribe();
      workgroupUnsubscribe();
    }
  }, [user, effectiveCompanyId, isOwner, selectedCompanyId]);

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
    if (!user || !effectiveCompanyId) return;
    setIsSubmitting(true);
    try {
      const submissionData: any = {
        ...data,
        companyId: effectiveCompanyId,
        updatedAt: serverTimestamp(),
      };

      let mappingId = editingMapping?.id;

      if (editingMapping) {
        const mappingDocRef = doc(db, 'ctiMappings', editingMapping.id);
        updateDoc(mappingDocRef, submissionData)
          .catch(async () => {
             errorEmitter.emit('permission-error', new FirestorePermissionError({ path: mappingDocRef.path, operation: 'update', requestResourceData: submissionData }));
          });
        toast({ title: 'Mapping Updated', description: `Mapping for "${data.reason}" has been updated.` });
      } else {
        const newMappingRef = doc(collection(db, 'ctiMappings'));
        mappingId = newMappingRef.id;
        submissionData.createdAt = serverTimestamp();
        
        setDoc(newMappingRef, submissionData)
          .catch(async () => {
             errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'ctiMappings', operation: 'create', requestResourceData: submissionData }));
          });
        toast({ title: 'Mapping Added', description: `New mapping for "${data.reason}" has been added.` });
      }

      // Backup to Firebase Storage as requested
      if (mappingId) {
        const backupData = {
            ...submissionData,
            id: mappingId,
            updatedAt: new Date().toISOString(),
            createdAt: editingMapping ? editingMapping.createdAt : new Date().toISOString()
        };
        const storagePath = `backups/cti-mappings/${effectiveCompanyId}/${mappingId}.json`;
        const sRef = ref(storage, storagePath);
        uploadString(sRef, JSON.stringify(backupData, null, 2), 'raw')
            .catch(err => console.error("Storage backup failed:", err));
      }

      setIsDialogOpen(false);
      form.reset();
    } catch (error) {
      console.error('Error saving CTI mapping:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMapping = async () => {
    if (!mappingToDelete) return;
    setIsSubmitting(true);
    try {
      const mappingDocRef = doc(db, 'ctiMappings', mappingToDelete.id);
      deleteDoc(mappingDocRef)
        .catch(async () => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({ path: mappingDocRef.path, operation: 'delete' }));
        });
      toast({ title: 'Mapping Deleted', description: `Mapping for "${mappingToDelete.reason}" has been deleted.` });
      setMappingToDelete(null);
    } catch (error) {
      console.error('Error deleting CTI mapping:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">CTI Mappings</h1>
          <p className="text-muted-foreground">Manage ticket categories, types, and reasons for specific organizations.</p>
        </div>
        <Button onClick={() => handleOpenDialog()} size="lg" disabled={isOwner && !selectedCompanyId}>
          <PlusCircle className="mr-2 h-5 w-5" /> Add New Mapping
        </Button>
      </div>

      {isOwner && (
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              <CardTitle className="text-lg">Select Company Context</CardTitle>
            </div>
            <CardDescription>You must select a company to view or manage its CTI mappings.</CardDescription>
          </CardHeader>
          <CardContent>
            <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
              <SelectTrigger className="w-full sm:w-[350px] bg-background">
                <SelectValue placeholder="-- Choose a Company --" />
              </SelectTrigger>
              <SelectContent>
                {companies.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      )}

      {isOwner && !selectedCompanyId ? (
        <div className="flex flex-col items-center justify-center h-80 border-2 border-dashed rounded-xl bg-muted/20">
          <Building2 className="h-16 w-16 text-muted-foreground/40 mb-4" />
          <h3 className="text-xl font-semibold text-muted-foreground">No Company Selected</h3>
          <p className="text-muted-foreground max-w-sm text-center mt-2">Please select a company from the dropdown above to view its configuration.</p>
        </div>
      ) : (
        <Card className="shadow-xl">
          <CardHeader>
            <CardTitle>Mappings List ({mappings.length})</CardTitle>
            <CardDescription>Configuration for {isOwner ? companies.find(c => c.id === selectedCompanyId)?.name : 'your company'}.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center items-center h-60">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
              </div>
            ) : mappings.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md">
                <Settings className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground text-lg">No mappings found for this selection.</p>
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
                                  This action will permanently delete the CTI mapping for reason "{mappingToDelete?.reason}".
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
      )}

      <Dialog open={isDialogOpen} onOpenChange={(open) => {
          if (!open) { form.reset(); setEditingMapping(null); }
          setIsDialogOpen(open);
        }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingMapping ? 'Edit Mapping' : 'Add New Mapping'}</DialogTitle>
            <DialogDescription>
              Associate a reason with Category/Type for {isOwner ? companies.find(c => c.id === selectedCompanyId)?.name : 'your company'}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
            <div>
              <Label htmlFor="reason">Reason</Label>
              <Input id="reason" {...form.register('reason')} placeholder="e.g., Damaged Item" />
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
                      <SelectTrigger id="category"><SelectValue placeholder="Category" /></SelectTrigger>
                      <SelectContent>
                        {categories.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div>
                <Label htmlFor="type">Type</Label>
                <Controller
                  name="type"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <SelectTrigger id="type"><SelectValue placeholder="Type" /></SelectTrigger>
                      <SelectContent>
                        {types.map(typeVal => <SelectItem key={typeVal} value={typeVal}>{typeVal}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="defaultWorkgroupId">Default Workgroup (Optional)</Label>
              <Controller
                name="defaultWorkgroupId"
                control={form.control}
                render={({ field }) => (
                  <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'}>
                    <SelectTrigger id="defaultWorkgroupId"><SelectValue placeholder="Select workgroup" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">-- No Default Workgroup --</SelectItem>
                      {workgroups.map(wg => <SelectItem key={wg} value={wg}>{wg}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div>
              <Label htmlFor="slaDurationHours">SLA (Hours)</Label>
              <Input id="slaDurationHours" type="number" {...form.register('slaDurationHours')} placeholder="e.g., 8" />
            </div>

            <div>
              <Label htmlFor="breachEscalationEmail">Escalation Email</Label>
              <Input id="breachEscalationEmail" type="email" {...form.register('breachEscalationEmail')} placeholder="supervisor@example.com" />
            </div>
            
            <DialogFooter className="pt-4">
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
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
