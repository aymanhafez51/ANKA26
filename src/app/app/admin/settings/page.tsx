'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlusCircle, Edit, Trash2, Loader2, Info, ListFilter, AlertCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { db } from '@/lib/firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp, where } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import type { Workgroup, TicketSourceItem, TicketServiceProductItem, TicketCategoryItem, TicketTypeItem, LocationItem } from '@/types';

const nameSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
});

const workgroupSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().optional(),
});

interface ManageListProps<TItem extends { id: string; name: string; description?: string }, TFormValues extends z.ZodTypeAny> {
  collectionName: string;
  itemNameSingular: string;
  itemNamePlural: string;
  itemSchema: TFormValues;
  defaultFormValues: z.infer<TFormValues>;
  isWorkgroup?: boolean;
}

function ManageList<TItem extends { id: string; name: string; description?: string }, TFormValues extends z.ZodTypeAny>({
  collectionName,
  itemNameSingular,
  itemNamePlural,
  itemSchema,
  defaultFormValues,
  isWorkgroup = false,
}: ManageListProps<TItem, TFormValues>) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<TItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [indexError, setIndexError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<TItem | null>(null);

  const form = useForm<z.infer<TFormValues>>({
    resolver: zodResolver(itemSchema),
    defaultValues: defaultFormValues,
  });

  useEffect(() => {
    if (!user) return;
    setIsLoading(true);
    setIndexError(false);
    const itemsRef = collection(db, collectionName);
    
    // Multi-tenancy filtering
    const q = user.role === 'Owner' 
      ? query(itemsRef, orderBy('name', 'asc'))
      : query(itemsRef, where('companyId', '==', user.companyId), orderBy('name', 'asc'));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedItems: TItem[] = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TItem));
      setItems(fetchedItems);
      setIsLoading(false);
      setIndexError(false);
    }, async (error) => {
      console.error(`Error loading ${collectionName}:`, error);
      if (error.code === 'failed-precondition' && error.message.includes('index')) {
        setIndexError(true);
      } else {
        const permissionError = new FirestorePermissionError({ path: collectionName, operation: 'list' });
        errorEmitter.emit('permission-error', permissionError);
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [collectionName, user]);

  const handleOpenDialog = (item: TItem | null = null) => {
    setEditingItem(item);
    if (item) {
      const resetValues: any = { name: item.name };
      if (isWorkgroup && item.description) resetValues.description = item.description;
      form.reset(resetValues);
    } else {
      form.reset(defaultFormValues);
    }
    setIsDialogOpen(true);
  };

  const onSubmit = async (data: z.infer<TFormValues>) => {
    if (!user) return;
    setIsSubmitting(true);
    
    try {
      const submissionData: any = { 
        ...data, 
        companyId: user.companyId || 'global', 
        updatedAt: serverTimestamp() 
      };
      
      if (editingItem) {
        const itemDocRef = doc(db, collectionName, editingItem.id);
        updateDoc(itemDocRef, submissionData)
          .catch(async () => {
            const permissionError = new FirestorePermissionError({ 
              path: itemDocRef.path, 
              operation: 'update', 
              requestResourceData: submissionData 
            });
            errorEmitter.emit('permission-error', permissionError);
          });
        toast({ title: `${itemNameSingular} Updated`, description: `"${(data as any).name}" has been updated.` });
      } else {
        if (isWorkgroup) submissionData.memberIds = [];
        submissionData.createdAt = serverTimestamp();
        addDoc(collection(db, collectionName), submissionData)
          .catch(async () => {
            const permissionError = new FirestorePermissionError({ 
              path: collectionName, 
              operation: 'create', 
              requestResourceData: submissionData 
            });
            errorEmitter.emit('permission-error', permissionError);
          });
        toast({ title: `${itemNameSingular} Added`, description: `"${(data as any).name}" has been added.` });
      }
      
      setIsDialogOpen(false);
      form.reset(defaultFormValues);
    } catch (error) {
      console.error(`Error initiating ${itemNameSingular} save:`, error);
      toast({ title: 'Error', description: 'Failed to save item. Please try again.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!itemToDelete) return;
    setIsSubmitting(true);
    try {
      const itemDocRef = doc(db, collectionName, itemToDelete.id);
      deleteDoc(itemDocRef)
        .catch(async () => {
          const permissionError = new FirestorePermissionError({ path: itemDocRef.path, operation: 'delete' });
          errorEmitter.emit('permission-error', permissionError);
        });
      toast({ title: `${itemNameSingular} Deleted`, description: `"${itemToDelete.name}" has been removed.` });
      setItemToDelete(null);
    } catch (error) {
      console.error(`Error deleting ${itemNameSingular}:`, error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="shadow-lg mt-4 border-primary/10">
      <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <CardTitle>Manage {itemNamePlural}</CardTitle>
          <CardDescription>View and manage {itemNamePlural.toLowerCase()} for your organization.</CardDescription>
        </div>
        <Button onClick={() => handleOpenDialog()} disabled={indexError}><PlusCircle className="mr-2 h-5 w-5" /> Add {itemNameSingular}</Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center h-40"><Loader2 className="h-10 w-10 animate-spin text-primary" /></div>
        ) : indexError ? (
          <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed rounded-md bg-destructive/5 text-destructive p-6 text-center">
            <AlertCircle className="h-10 w-10 mb-3" />
            <p className="font-semibold">Database Indexing in Progress</p>
            <p className="text-sm text-muted-foreground max-w-sm">Firestore is currently building the necessary indexes to filter this list by company. This usually takes 2-5 minutes. Please refresh the page shortly.</p>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed rounded-md">
            <Info className="h-10 w-10 text-muted-foreground mb-3" /><p className="text-muted-foreground">No {itemNamePlural.toLowerCase()} found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  {isWorkgroup && <TableHead>Description</TableHead>}
                  <TableHead className="text-right w-[100px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id} className="hover:bg-muted/30 transition-colors">
                    <TableCell className="font-medium">{item.name}</TableCell>
                    {isWorkgroup && <TableCell>{item.description || 'N/A'}</TableCell>}
                    <TableCell className="text-right space-x-1">
                      <Button variant="ghost" size="icon" onClick={() => handleOpenDialog(item)}><Edit className="h-4 w-4" /></Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="text-destructive" onClick={() => setItemToDelete(item)}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete "{itemToDelete?.name}".</AlertDialogDescription></AlertDialogHeader>
                          <AlertDialogFooter><AlertDialogCancel onClick={() => setItemToDelete(null)}>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDeleteItem} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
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

      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) { form.reset(defaultFormValues); setEditingItem(null); } setIsDialogOpen(open); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editingItem ? `Edit ${itemNameSingular}` : `Add New ${itemNameSingular}`}</DialogTitle><DialogDescription>Provide details for the {itemNameSingular.toLowerCase()}.</DialogDescription></DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-3">
            <div className="space-y-2"><Label htmlFor="name">Name</Label><Input id="name" {...form.register('name')} placeholder="Enter name" disabled={isSubmitting} />{form.formState.errors.name && <p className="text-xs text-destructive">{form.formState.errors.name.message as string}</p>}</div>
            {isWorkgroup && (<div className="space-y-2"><Label htmlFor="description">Description</Label><Input id="description" {...form.register('description')} placeholder="Optional description" disabled={isSubmitting} /></div>)}
            <DialogFooter className="pt-3">
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Save'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export default function SystemListsPage() {
  const [activeList, setActiveList] = useState('categories');

  const listOptions = [
    { value: 'categories', label: 'Ticket Categories' },
    { value: 'types', label: 'Ticket Types' },
    { value: 'sources', label: 'Ticket Sources' },
    { value: 'service-products', label: 'Ticket Service/Products' },
    { value: 'workgroups', label: 'Workgroups' },
    { value: 'locations', label: 'Locations' },
  ];

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">System Lists</h1>
          <p className="text-muted-foreground">Manage the core organizational data lists used across the system.</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-muted/30 p-4 rounded-xl border border-border/50 shadow-sm">
        <div className="flex items-center gap-2">
          <ListFilter className="h-5 w-5 text-primary" /><Label htmlFor="list-selector" className="text-sm font-semibold whitespace-nowrap">Select list to manage:</Label>
        </div>
        <Select value={activeList} onValueChange={setActiveList}>
          <SelectTrigger id="list-selector" className="w-full sm:w-[300px] bg-background"><SelectValue /></SelectTrigger>
          <SelectContent>{listOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}</SelectContent>
        </Select>
      </div>

      <Tabs value={activeList} className="w-full">
        <TabsContent value="categories" className="mt-0">
          <ManageList<TicketCategoryItem, typeof nameSchema> collectionName="ticketCategories" itemNameSingular="Category" itemNamePlural="Ticket Categories" itemSchema={nameSchema} defaultFormValues={{ name: '' }} />
        </TabsContent>
        <TabsContent value="types" className="mt-0">
          <ManageList<TicketTypeItem, typeof nameSchema> collectionName="ticketTypes" itemNameSingular="Type" itemNamePlural="Ticket Types" itemSchema={nameSchema} defaultFormValues={{ name: '' }} />
        </TabsContent>
        <TabsContent value="sources" className="mt-0">
          <ManageList<TicketSourceItem, typeof nameSchema> collectionName="ticketSources" itemNameSingular="Source" itemNamePlural="Ticket Sources" itemSchema={nameSchema} defaultFormValues={{ name: '' }} />
        </TabsContent>
        <TabsContent value="service-products" className="mt-0">
          <ManageList<TicketServiceProductItem, typeof nameSchema> collectionName="ticketServiceProducts" itemNameSingular="Service/Product" itemNamePlural="Ticket Service/Products" itemSchema={nameSchema} defaultFormValues={{ name: '' }} />
        </TabsContent>
        <TabsContent value="workgroups" className="mt-0">
           <ManageList<Workgroup, typeof workgroupSchema> collectionName="workgroups" itemNameSingular="Workgroup" itemNamePlural="Workgroups" itemSchema={workgroupSchema} defaultFormValues={{ name: '', description: '' }} isWorkgroup={true} />
        </TabsContent>
        <TabsContent value="locations" className="mt-0">
           <ManageList<LocationItem, typeof nameSchema> collectionName="ticketLocations" itemNameSingular="Location" itemNamePlural="Locations" itemSchema={nameSchema} defaultFormValues={{ name: '' }} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
