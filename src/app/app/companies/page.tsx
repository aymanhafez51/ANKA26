'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { PlusCircle, Edit, Trash2, Loader2, Building2, Info } from 'lucide-react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { db } from '@/lib/firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import type { Company } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';

const companySchema = z.object({
  name: z.string().min(2, 'Company name must be at least 2 characters.'),
  domain: z.string().optional().nullable(),
  contactEmail: z.string().email('Invalid email').optional().nullable().or(z.literal('')),
  contactPhone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  status: z.boolean().default(true),
});

type CompanyFormValues = z.infer<typeof companySchema>;

export default function CompaniesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [companyToDelete, setCompanyToDelete] = useState<Company | null>(null);

  const form = useForm<CompanyFormValues>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      name: '',
      domain: '',
      contactEmail: '',
      contactPhone: '',
      address: '',
      status: true,
    },
  });

  useEffect(() => {
    if (user?.role !== 'Owner') return;

    setIsLoading(true);
    const companiesRef = collection(db, 'companies');
    const q = query(companiesRef, orderBy('name', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Company[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      } as Company));
      setCompanies(fetched);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching companies:", error);
      toast({ title: 'Error', description: 'Could not load companies.', variant: 'destructive' });
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [user, toast]);

  const handleOpenDialog = (company: Company | null = null) => {
    setEditingCompany(company);
    if (company) {
      form.reset({
        name: company.name,
        domain: company.domain || '',
        contactEmail: company.contactEmail || '',
        contactPhone: company.contactPhone || '',
        address: company.address || '',
        status: company.status === 'Active',
      });
    } else {
      form.reset({ name: '', domain: '', contactEmail: '', contactPhone: '', address: '', status: true });
    }
    setIsDialogOpen(true);
  };

  const onSubmit = async (data: CompanyFormValues) => {
    setIsSubmitting(true);
    try {
      const payload = {
        ...data,
        status: data.status ? 'Active' : 'Inactive',
        updatedAt: serverTimestamp(),
      };

      if (editingCompany) {
        await updateDoc(doc(db, 'companies', editingCompany.id), payload);
        toast({ title: 'Success', description: 'Company updated successfully.' });
      } else {
        await addDoc(collection(db, 'companies'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        toast({ title: 'Success', description: 'New company added.' });
      }
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error saving company:", error);
      toast({ title: 'Error', description: 'Could not save company.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!companyToDelete) return;
    setIsSubmitting(true);
    try {
      await deleteDoc(doc(db, 'companies', companyToDelete.id));
      toast({ title: 'Deleted', description: 'Company has been removed.' });
      setCompanyToDelete(null);
    } catch (error) {
      console.error("Error deleting company:", error);
      toast({ title: 'Error', description: 'Could not delete company.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (user?.role !== 'Owner') {
    return (
      <div className="flex flex-col items-center justify-center h-screen">
        <Building2 className="h-16 w-16 text-muted-foreground mb-4" />
        <h2 className="text-2xl font-bold">Unauthorized Access</h2>
        <p className="text-muted-foreground">Only the system Owner can manage companies.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 py-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Companies</h1>
          <p className="text-muted-foreground">Manage organizational entities within ANKA Smart Flow.</p>
        </div>
        <Button onClick={() => handleOpenDialog()}>
          <PlusCircle className="mr-2 h-5 w-5" /> Add New Company
        </Button>
      </div>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>Current Companies ({companies.length})</CardTitle>
          <CardDescription>View and manage registered companies.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center h-40">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
            </div>
          ) : companies.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed rounded-md">
              <Building2 className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-muted-foreground">No companies found.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company Name</TableHead>
                  <TableHead>Domain</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((company) => (
                  <TableRow key={company.id}>
                    <TableCell className="font-medium">{company.name}</TableCell>
                    <TableCell>{company.domain || 'N/A'}</TableCell>
                    <TableCell>{company.contactEmail || 'N/A'}</TableCell>
                    <TableCell>
                      <Badge variant={company.status === 'Active' ? 'default' : 'destructive'}>
                        {company.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button variant="ghost" size="icon" onClick={() => handleOpenDialog(company)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setCompanyToDelete(company)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Company?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to delete "{companyToDelete?.name}"? This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel onClick={() => setCompanyToDelete(null)}>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        if (!open) setEditingCompany(null);
        setIsDialogOpen(open);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCompany ? 'Edit Company' : 'Add New Company'}</DialogTitle>
            <DialogDescription>Enter company details below.</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Company Name</Label>
              <Input id="name" {...form.register('name')} placeholder="Acme Corp" />
              {form.formState.errors.name && <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="domain">Domain (Optional)</Label>
              <Input id="domain" {...form.register('domain')} placeholder="acme.com" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contactEmail">Contact Email</Label>
              <Input id="contactEmail" type="email" {...form.register('contactEmail')} placeholder="info@acme.com" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contactPhone">Contact Phone</Label>
              <Input id="contactPhone" {...form.register('contactPhone')} placeholder="+1 234 567 890" />
            </div>
            <div className="flex items-center space-x-2 py-2">
              <Controller
                name="status"
                control={form.control}
                render={({ field }) => (
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                )}
              />
              <Label>Active Status</Label>
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingCompany ? 'Save Changes' : 'Create Company'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
