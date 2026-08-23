
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlusCircle, Edit, Trash2, Loader2, Settings, Info, ListFilter } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { db } from '@/lib/firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import type { Workgroup, TicketSourceItem, TicketServiceProductItem, TicketCategoryItem, TicketTypeItem, LocationItem } from '@/types';

// Schemas
const nameSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
});
type NameFormValues = z.infer<typeof nameSchema>;

const workgroupSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().optional(),
});
type WorkgroupFormValues = z.infer<typeof workgroupSchema>;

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
  const { toast } = useToast();
  const [items, setItems] = useState<TItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<TItem | null>(null);

  const form = useForm<z.infer<TFormValues>>({
    resolver: zodResolver(itemSchema),
    defaultValues: defaultFormValues,
  });

  useEffect(() => {
    setIsLoading(true);
    const itemsCollectionRef = collection(db, collectionName);
    const q = query(itemsCollectionRef, orderBy('name', 'asc'));

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const fetchedItems: TItem[] = [];
      querySnapshot.forEach((doc) => {
        fetchedItems.push({ id: doc.id, ...doc.data() } as TItem);
      });
      setItems(fetchedItems);
      setIsLoading(false);
    }, (error) => {
      console.error(`Error fetching ${itemNamePlural}: `, error);
      toast({
        title: `Error Fetching ${itemNamePlural}`,
        description: `Could not load ${itemNamePlural}. Please try again.`,
        variant: 'destructive',
      });
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [collectionName, itemNamePlural, toast]);

  const handleOpenDialog = (item: TItem | null = null) => {
    setEditingItem(item);
    if (item) {
      const resetValues: any = { name: item.name };
      if (isWorkgroup && item.description) {
        resetValues.description = item.description;
      }
      form.reset(resetValues);
    } else {
      form.reset(defaultFormValues);
    }
    setIsDialogOpen(true);
  };

  const onSubmit = async (data: z.infer<TFormValues>) => {
    setIsSubmitting(true);
    try {
      const submissionData: any = { ...data };
      
      if (editingItem) {
        const itemDocRef = doc(db, collectionName, editingItem.id);
        const updatePayload: any = {
            ...submissionData,
            updatedAt: serverTimestamp(),
        };
        await updateDoc(itemDocRef, updatePayload);
        toast({ title: `${itemNameSingular} Updated`, description: `${itemNameSingular} "${(data as any).name}" has been updated.` });
      } else {
        if (isWorkgroup) {
            submissionData.memberIds = [];
        }
        const addPayload = {
            ...submissionData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };
        await addDoc(collection(db, collectionName), addPayload);
        toast({ title: `${itemNameSingular} Added`, description: `New ${itemNameSingular.toLowerCase()} "${(data as any).name}" has been added.` });
      }
      setIsDialogOpen(false);
      form.reset(defaultFormValues);
    } catch (error) {
      console.error(`Error saving ${itemNameSingular}:`, error);
      toast({
        title: 'Save Failed',
        description: `Could not save ${itemNameSingular.toLowerCase()}. Please try again.`,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!itemToDelete) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, collectionName, itemToDelete.id));
      toast({ title: `${itemNameSingular} Deleted`, description: `${itemNameSingular} "${itemToDelete.name}" has been deleted.` });
      setItemToDelete(null);
    } catch (error) {
      console.error(`Error deleting ${itemNameSingular}:`, error);
      toast({
        title: 'Deletion Failed',
        description: `Could not delete ${itemNameSingular.toLowerCase()}. Please try again.`,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="shadow-lg mt-4 border-primary/10">
      <CardHeader className="flex flex-row justify-between items-center">
        <div>
          <CardTitle>Manage {itemNamePlural}</CardTitle>
          <CardDescription>Add, edit, or remove {itemNamePlural.toLowerCase()} in the system.</CardDescription>
        </div>
        <Button onClick={() => handleOpenDialog()}>
          <PlusCircle className="mr-2 h-5 w-5" /> Add New {itemNameSingular}
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center h-40">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed rounded-md">
            <Info className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No {itemNamePlural.toLowerCase()} found.</p>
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
                      <Button variant="ghost" size="icon" title={`Edit ${itemNameSingular}`} className="h-8 w-8" onClick={() => handleOpenDialog(item)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" title={`Delete ${itemNameSingular}`} className="text-destructive hover:text-destructive h-8 w-8" onClick={() => setItemToDelete(item)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This action will permanently delete the {itemNameSingular.toLowerCase()} "{itemToDelete?.name}". This cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel onClick={() => setItemToDelete(null)}>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDeleteItem} className="bg-destructive hover:bg-destructive/90">
                              Delete {itemNameSingular}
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

      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        if (!open) { form.reset(defaultFormValues); setEditingItem(null); }
        setIsDialogOpen(open);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingItem ? `Edit ${itemNameSingular}` : `Add New ${itemNameSingular}`}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-3">
            <div>
              <Label htmlFor="name">Name</Label>
              <Input id="name" {...form.register('name')} placeholder={`${itemNameSingular} name`} />
              {form.formState.errors.name && <p className="text-sm text-destructive mt-1">{(form.formState.errors.name as any).message}</p>}
            </div>
            {isWorkgroup && (
              <div>
                <Label htmlFor="description">Description (Optional)</Label>
                <Input id="description" {...form.register('description')} placeholder="Workgroup description" />
              </div>
            )}
            <DialogFooter className="pt-3">
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (editingItem ? 'Save Changes' : `Save ${itemNameSingular}`)}
              </Button>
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
          <p className="text-muted-foreground">Manage various system-wide lists used in ticket creation and management.</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-muted/30 p-4 rounded-xl border border-border/50 shadow-sm">
        <div className="flex items-center gap-2">
          <ListFilter className="h-5 w-5 text-primary" />
          <Label htmlFor="list-selector" className="text-sm font-semibold whitespace-nowrap">Select list to manage:</Label>
        </div>
        <Select value={activeList} onValueChange={setActiveList}>
          <SelectTrigger id="list-selector" className="w-full sm:w-[300px] bg-background">
            <SelectValue placeholder="Select a list" />
          </SelectTrigger>
          <SelectContent>
            {listOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Tabs value={activeList} className="w-full">
        <TabsContent value="categories" className="mt-0">
          <ManageList<TicketCategoryItem, typeof nameSchema>
            collectionName="ticketCategories"
            itemNameSingular="Category"
            itemNamePlural="Ticket Categories"
            itemSchema={nameSchema}
            defaultFormValues={{ name: '' }}
          />
        </TabsContent>
        
        <TabsContent value="types" className="mt-0">
          <ManageList<TicketTypeItem, typeof nameSchema>
            collectionName="ticketTypes"
            itemNameSingular="Type"
            itemNamePlural="Ticket Types"
            itemSchema={nameSchema}
            defaultFormValues={{ name: '' }}
          />
        </TabsContent>

        <TabsContent value="sources" className="mt-0">
          <ManageList<TicketSourceItem, typeof nameSchema>
            collectionName="ticketSources"
            itemNameSingular="Source"
            itemNamePlural="Ticket Sources"
            itemSchema={nameSchema}
            defaultFormValues={{ name: '' }}
          />
        </TabsContent>

        <TabsContent value="service-products" className="mt-0">
          <ManageList<TicketServiceProductItem, typeof nameSchema>
            collectionName="ticketServiceProducts"
            itemNameSingular="Service/Product"
            itemNamePlural="Ticket Service/Products"
            itemSchema={nameSchema}
            defaultFormValues={{ name: '' }}
          />
        </TabsContent>

        <TabsContent value="workgroups" className="mt-0">
           <ManageList<Workgroup, typeof workgroupSchema>
            collectionName="workgroups"
            itemNameSingular="Workgroup"
            itemNamePlural="Workgroups"
            itemSchema={workgroupSchema}
            defaultFormValues={{ name: '', description: '' }}
            isWorkgroup={true}
          />
        </TabsContent>
        
        <TabsContent value="locations" className="mt-0">
           <ManageList<LocationItem, typeof nameSchema>
            collectionName="ticketLocations"
            itemNameSingular="Location"
            itemNamePlural="Locations"
            itemSchema={nameSchema}
            defaultFormValues={{ name: '' }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
