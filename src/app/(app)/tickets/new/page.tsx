
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from '@/components/ui/card';
import { triageTicket } from '@/ai/flows/ticket-triage';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2, Save, Wand2, History, ExternalLink } from 'lucide-react';
import { TICKET_REASONS } from '@/config/site';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, serverTimestamp, doc, setDoc, query, orderBy, onSnapshot, where, getDocs, Timestamp } from 'firebase/firestore';
import { ref as storageRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import type { Ticket, TicketAttachment } from '@/types';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

const MAX_FILES = 5;
const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const fileSchema = z.custom<File>((val) => val instanceof File, 'Please upload a file')
  .refine(
    (file) => file.size <= MAX_FILE_SIZE_BYTES,
    (file) => ({ 
      message: `File "${file.name}" is too large. Size should be less than ${MAX_FILE_SIZE_MB}MB. Current: ${(file.size / (1024*1024)).toFixed(2)}MB`
    })
  );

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
  attachments: z.array(fileSchema).max(MAX_FILES, `You can upload a maximum of ${MAX_FILES} files.`).optional(),
});

type TicketFormValues = z.infer<typeof ticketFormSchema>;

export default function CreateTicketPage() {
  const { user, isLoading: isUserLoading } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [attachedFilesClient, setAttachedFilesClient] = useState<File[]>([]);
  
  const [previousTickets, setPreviousTickets] = useState<Ticket[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchedPhone, setSearchedPhone] = useState<string | null>(null);

  const [categories, setCategories] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [serviceProducts, setServiceProducts] = useState<string[]>([]);

  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketFormSchema),
    defaultValues: {
      customerName: '',
      customerPhone: '',
      description: '',
      category: '',
      type: '',
      reason: '',
      orderNumber: '',
      articleNumber: '',
      source: '',
      serviceProduct: '',
      address: '',
      attachments: [],
    },
  });

  const customerPhoneValue = form.watch('customerPhone');

  const fetchPreviousTickets = useCallback(async (phone: string) => {
    if (!phone || phone.trim().length < 5) {
      setPreviousTickets([]);
      setSearchedPhone(null);
      return;
    }
    setIsSearching(true);
    setSearchedPhone(phone);
    try {
      const ticketsRef = collection(db, 'tickets');
      const q = query(
        ticketsRef,
        where('customerPhone', '==', phone),
        orderBy('createdAt', 'desc')
      );
      const querySnapshot = await getDocs(q);
      const tickets: Ticket[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        let createdAtISO = new Date().toISOString(); 
        if (data.createdAt instanceof Timestamp) {
          createdAtISO = data.createdAt.toDate().toISOString();
        }
        tickets.push({ id: doc.id, ...data, createdAt: createdAtISO } as Ticket);
      });
      setPreviousTickets(tickets);
    } catch (error) {
      console.error("Error fetching previous tickets:", error);
      toast({
        title: "Error",
        description: "Could not fetch previous tickets.",
        variant: "destructive",
      });
    } finally {
      setIsSearching(false);
    }
  }, [toast]);

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      fetchPreviousTickets(customerPhoneValue);
    }, 500); // 500ms debounce

    return () => clearTimeout(debounceTimer);
  }, [customerPhoneValue, fetchPreviousTickets]);
  
  useEffect(() => {
    const fetchListItems = (collectionName: string, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
        try {
            const q = query(collection(db, collectionName), orderBy('name', 'asc'));
            const unsubscribe = onSnapshot(q, (snapshot) => {
                setter(snapshot.docs.map(doc => doc.data().name));
            });
            return unsubscribe;
        } catch (error) {
            console.error(`Error fetching ${collectionName}:`, error);
            toast({
                title: `Error fetching ${collectionName}`,
                description: 'Could not load list items.',
                variant: 'destructive',
            });
            return () => {};
        }
    };
    
    const unsubscribers = [
        fetchListItems('ticketCategories', setCategories),
        fetchListItems('ticketTypes', setTypes),
        fetchListItems('ticketSources', setSources),
        fetchListItems('ticketServiceProducts', setServiceProducts),
    ];
    
    // Cleanup
    return () => {
        unsubscribers.forEach(unsub => unsub());
    };
  }, [toast]);


  const handleGetAiSuggestions = async () => {
    const currentDescription = form.getValues('description');
    if (!currentDescription || currentDescription.trim().length < 20) {
      toast({
        title: 'Description Too Short',
        description: 'Please provide a description of at least 20 characters for AI suggestions.',
        variant: 'destructive',
      });
      return;
    }

    setIsAiLoading(true);
    try {
      const result = await triageTicket({ description: currentDescription });
      form.setValue('category', result.category, { shouldValidate: true });
      form.setValue('type', result.type, { shouldValidate: true });
      form.setValue('reason', result.reason, { shouldValidate: true });
      form.setValue('description', result.rewrittenDescription, { shouldValidate: true });
      toast({
        title: 'AI Suggestions Applied',
        description: 'Form fields have been updated with AI suggestions.',
      });
    } catch (err) {
      console.error('AI Triage Error:', err);
      toast({
        title: 'AI Triage Error',
        description: 'Could not fetch suggestions from AI. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const newFilesInput = Array.from(event.target.files);
      const currentFilesState = attachedFilesClient;
      let allValidNewFiles: File[] = [];

      for (const file of newFilesInput) {
        const validationResult = fileSchema.safeParse(file);
        if (!validationResult.success) {
            const errorMessage = validationResult.error.errors[0]?.message || `File "${file.name}" is invalid.`;
            toast({
                title: "Invalid File",
                description: errorMessage,
                variant: "destructive",
            });
        } else {
            allValidNewFiles.push(file);
        }
      }
      
      const combinedFiles = [...currentFilesState, ...allValidNewFiles];

      if (combinedFiles.length > MAX_FILES) {
        toast({
            title: "Attachment Limit Exceeded",
            description: `You can upload a maximum of ${MAX_FILES} files. Only the first ${MAX_FILES} files were kept.`,
            variant: "destructive"
        });
        const limitedFiles = combinedFiles.slice(0, MAX_FILES);
        setAttachedFilesClient(limitedFiles); 
        form.setValue("attachments", limitedFiles, { shouldValidate: true }); 
      } else {
        setAttachedFilesClient(combinedFiles); 
        form.setValue("attachments", combinedFiles, { shouldValidate: true }); 
      }
      event.target.value = ''; 
    }
  };

  const removeFile = (fileNameToRemove: string) => {
    const updatedFiles = attachedFilesClient.filter(file => file.name !== fileNameToRemove);
    setAttachedFilesClient(updatedFiles);
    form.setValue("attachments", updatedFiles, { shouldValidate: true });
  };

  const onSubmit = async (data: TicketFormValues) => {
    if (!user) {
      toast({ title: 'Authentication Error', description: 'User not found. Please log in.', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    console.log('Form submitted. User:', user.id, 'Data:', data);

    const ticketDocRef = doc(collection(db, 'tickets')); 
    const ticketId = ticketDocRef.id;
    console.log('Generated Ticket ID:', ticketId);

    try {
      const uploadedAttachments: TicketAttachment[] = [];
      const filesToUpload = data.attachments || []; 
      console.log(`Found ${filesToUpload.length} files to attempt upload for ticket ${ticketId}.`);

      const uploadPromises = filesToUpload.map(file => {
        const filePath = `ticket-attachments/${Date.now()}-${file.name.replace(/\s+/g, '_')}`;
        const fileStorageRef = storageRef(storage, filePath); 
        console.log(`Preparing to upload ${file.name} to ${filePath}`);

        toast({ title: 'Starting upload...', description: `Starting upload for ${file.name}`, duration: 3000 });
        
        return new Promise<TicketAttachment>((resolve, reject) => {
            console.log('File upload promise created for:', file.name);
            const uploadTask = uploadBytesResumable(fileStorageRef, file);
            console.log('Upload task initiated for:', file.name);

            uploadTask.on(
                'state_changed',
                (snapshot) => {
                    const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                    console.log(`Upload for ${file.name} is ${progress.toFixed(2)}% done. State: ${snapshot.state}`);
                },
                (error) => { 
                    console.error(`UPLOAD TASK ERROR for ${file.name}: Code: ${error.code || 'N/A'}, Message: ${error.message}`, error);
                    toast({
                        title: 'Upload Failed',
                        description: `Could not upload ${file.name}. Error: ${error.code || 'UnknownFirebaseStorageError'} - ${error.message}. Check console, network tab & Firebase Storage Rules.`,
                        variant: 'destructive',
                        duration: 10000,
                    });
                    reject(error); 
                },
                async () => { 
                    console.log(`Upload complete for ${file.name}. Getting download URL...`);
                    try {
                        const url = await getDownloadURL(uploadTask.snapshot.ref);
                        console.log(`Download URL for ${file.name}: ${url}`);
                        toast({ title: 'File Uploaded!', description: `${file.name} uploaded successfully.`, duration: 3000 });
                        resolve({
                            id: `${Date.now()}-${file.name.replace(/\s+/g, '_')}`,
                            name: file.name,
                            type: file.type,
                            size: file.size,
                            downloadURL: url,
                            storagePath: filePath,
                            uploadedAt: new Date().toISOString(),
                        }); 
                    } catch (getUrlError: any) {
                        console.error(`GET DOWNLOAD URL ERROR for ${file.name}: Code: ${getUrlError.code || 'N/A'}, Message: ${getUrlError.message}`, getUrlError);
                        toast({
                            title: 'Error Getting Download URL',
                            description: `Could not get download URL for ${file.name}. Error: ${getUrlError.code || 'UnknownError'} - ${getUrlError.message}`,
                            variant: 'destructive',
                            duration: 10000,
                        });
                        reject(getUrlError);
                    }
                }
            );
        });
      });

      if (uploadPromises.length > 0) {
        console.log('Waiting for all attachment uploads to complete...');
        const settledAttachments = await Promise.all(uploadPromises);
        uploadedAttachments.push(...settledAttachments);
        console.log('All attachments processed. Total uploaded:', uploadedAttachments.length);
      }


      const ticketData: Omit<Ticket, 'id'> = {
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        description: data.description,
        category: data.category,
        type: data.type,
        reason: data.reason,
        orderNumber: data.orderNumber || '',
        articleNumber: data.articleNumber || '',
        source: data.source,
        serviceProduct: data.serviceProduct,
        address: data.address || '',
        attachments: uploadedAttachments, 
        createdByUserId: user.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        status: 'New',
        priority: 'Medium',
        slaStatus: null,
        history: [], // Start with empty history, can add 'created' event later
      };
      
      console.log("Attempting to save ticketData to Firestore:", JSON.stringify(ticketData, null, 2));
      await setDoc(ticketDocRef, ticketData);

      toast({
        title: 'Ticket Created Successfully!',
        description: `Ticket for ${data.customerName} (ID: ${ticketId.substring(0,8)}...) has been registered.`,
      });
      form.reset();
      setAttachedFilesClient([]);
    } catch (error: any) {
      console.error('MAIN SUBMIT CATCH: Error creating ticket or during file upload process:', error);
      toast({
        title: 'Ticket Creation Failed',
        description: `An error occurred: ${error.message || 'Please check console for details.'}. Attachments may not have uploaded. Ensure Firebase Storage rules allow writes.`,
        variant: 'destructive',
        duration: 10000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isUserLoading) {
     return (
      <div className="flex justify-center items-center h-screen">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="ml-4">Loading user information...</p>
      </div>
    );
  }
  if (!user && !isUserLoading) {
     return (
      <div className="flex justify-center items-center h-screen">
        <p>User not authenticated. Please log in.</p>
      </div>
    );
  }


  return (
    <div className="py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-headline">Register New Ticket</h1>
        <p className="text-muted-foreground">Fill in the details below to create a new support ticket.</p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} id="ticketForm" className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle className="text-lg">Customer Information</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="customerName">Customer Name</Label>
                  <Input id="customerName" {...form.register('customerName')} />
                  {form.formState.errors.customerName && <p className="text-destructive text-sm mt-1">{form.formState.errors.customerName.message}</p>}
                </div>
                <div>
                  <Label htmlFor="customerPhone">Customer Phone</Label>
                  <Input id="customerPhone" {...form.register('customerPhone')} />
                  {form.formState.errors.customerPhone && <p className="text-destructive text-sm mt-1">{form.formState.errors.customerPhone.message}</p>}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-lg">Order Details (Optional)</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="orderNumber">Order Number</Label>
                  <Input id="orderNumber" {...form.register('orderNumber')} />
                  {form.formState.errors.orderNumber && <p className="text-destructive text-sm mt-1">{form.formState.errors.orderNumber.message}</p>}
                </div>
                <div>
                  <Label htmlFor="articleNumber">Article Number</Label>
                  <Input id="articleNumber" {...form.register('articleNumber')} />
                  {form.formState.errors.articleNumber && <p className="text-destructive text-sm mt-1">{form.formState.errors.articleNumber.message}</p>}
                </div>
              </CardContent>
            </Card>
          </div>
          
          <div className="space-y-6">
            <Card>
                <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                    <History className="h-5 w-5 text-primary" />
                    Previous Tickets
                </CardTitle>
                <CardDescription>Previously logged tickets for this phone number will appear here.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 h-[300px] overflow-y-auto pr-2">
                    {isSearching ? (
                        <div className="flex items-center justify-center h-full">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        </div>
                    ) : !searchedPhone ? (
                        <div className="flex items-center justify-center h-full text-center text-muted-foreground">
                            <p>Enter a phone number to search for previous tickets.</p>
                        </div>
                    ) : previousTickets.length === 0 ? (
                        <div className="flex items-center justify-center h-full text-center text-muted-foreground">
                            <p>No previous tickets found for this number.</p>
                        </div>
                    ) : (
                        <ul className="space-y-2">
                            {previousTickets.map((ticket) => (
                                <li key={ticket.id} className="flex items-center justify-between gap-2 rounded-md border p-2 hover:bg-muted/50">
                                    <div className="flex-1 truncate">
                                        <p className="font-semibold truncate" title={ticket.id}>{ticket.id.substring(0, 8)}...</p>
                                        <p className="text-sm text-muted-foreground truncate" title={ticket.reason}>{ticket.reason}</p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <Badge variant="outline">{ticket.status}</Badge>
                                        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                                            <Link href={`/app/tickets/${ticket.id}`} target="_blank" rel="noopener noreferrer">
                                                <ExternalLink className="h-4 w-4" />
                                            </Link>
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>
          </div>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <CardTitle className="text-lg">Ticket Details &amp; Description</CardTitle>
                <Button type="button" onClick={handleGetAiSuggestions} disabled={isAiLoading || isSubmitting} variant="outline" size="sm">
                    {isAiLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                    Get AI Suggestions
                </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" {...form.register('description')} rows={5} placeholder="Describe the issue or request in detail..." />
              <p className="text-xs text-muted-foreground mt-1">This content will be used for AI suggestions (min 20 characters).</p>
              {form.formState.errors.description && <p className="text-destructive text-sm mt-1">{form.formState.errors.description.message}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="category">Category</Label>
                <Controller
                  name="category"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                      <SelectContent>
                        {categories.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.category && <p className="text-destructive text-sm mt-1">{form.formState.errors.category.message}</p>}
              </div>
              <div>
                <Label htmlFor="type">Type</Label>
                 <Controller
                  name="type"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                      <SelectContent>
                        {types.map(typeValue => <SelectItem key={typeValue} value={typeValue}>{typeValue}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.type && <p className="text-destructive text-sm mt-1">{form.formState.errors.type.message}</p>}
              </div>
              <div>
                <Label htmlFor="reason">Reason</Label>
                 <Controller
                  name="reason"
                  control={form.control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <SelectTrigger><SelectValue placeholder="Select reason" /></SelectTrigger>
                      <SelectContent>
                       {TICKET_REASONS.map(reasonValue => <SelectItem key={reasonValue} value={reasonValue}>{reasonValue}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                />
                {form.formState.errors.reason && <p className="text-destructive text-sm mt-1">{form.formState.errors.reason.message}</p>}
              </div>
              <div>
                <Label htmlFor="source">Source</Label>
                <Controller
                    name="source"
                    control={form.control}
                    render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value || ''}>
                        <SelectTrigger><SelectValue placeholder="Select source" /></SelectTrigger>
                        <SelectContent>
                            {sources.map(sourceValue => <SelectItem key={sourceValue} value={sourceValue}>{sourceValue}</SelectItem>)}
                        </SelectContent>
                        </Select>
                    )}
                    />
                {form.formState.errors.source && <p className="text-destructive text-sm mt-1">{form.formState.errors.source.message}</p>}
              </div>
              <div>
                <Label htmlFor="serviceProduct">Service/Product</Label>
                 <Controller
                    name="serviceProduct"
                    control={form.control}
                    render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value || ''}>
                        <SelectTrigger><SelectValue placeholder="Select service/product" /></SelectTrigger>
                        <SelectContent>
                            {serviceProducts.map(sp => <SelectItem key={sp} value={sp}>{sp}</SelectItem>)}
                        </SelectContent>
                        </Select>
                    )}
                    />
                {form.formState.errors.serviceProduct && <p className="text-destructive text-sm mt-1">{form.formState.errors.serviceProduct.message}</p>}
              </div>
               <div>
                <Label htmlFor="address">Address (Optional)</Label>
                <Input id="address" {...form.register('address')} />
                {form.formState.errors.address && <p className="text-destructive text-sm mt-1">{form.formState.errors.address.message}</p>}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">Attachments (Optional)</CardTitle></CardHeader>
          <CardContent>
            <div>
                <Label htmlFor="attachments-input">Upload Files (Max {MAX_FILES} files, up to {MAX_FILE_SIZE_MB}MB each)</Label>
                <Input 
                    id="attachments-input" 
                    type="file" 
                    onChange={handleFileChange} 
                    multiple 
                    className="cursor-pointer" 
                    accept="image/jpeg,image/jpg,image/png,image/gif,image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt" 
                    disabled={isSubmitting} 
                />
                 <p className="text-xs text-muted-foreground mt-1">Accepted types: images (JPEG, PNG, GIF, etc.), PDF, DOC, DOCX, XLS, XLSX, TXT.</p>
                 
                {form.formState.errors.attachments?.message && typeof form.formState.errors.attachments.message === 'string' && (
                  <p className="text-destructive text-sm mt-1">{form.formState.errors.attachments.message}</p>
                )}
                {Array.isArray(form.formState.errors.attachments) && form.formState.errors.attachments.map((error, index) => {
                    if (error && error.message) {
                        return <p key={`file-err-${index}`} className="text-destructive text-sm mt-1">{error.message}</p>;
                    }
                    return null;
                })}

                 {attachedFilesClient.length > 0 && (
                    <div className="mt-2 space-y-1 text-sm">
                        <p className="font-medium">Selected files ({attachedFilesClient.length}/{MAX_FILES}):</p>
                        {attachedFilesClient.map(file => (
                        <div key={file.name + '-' + file.lastModified} className="flex justify-between items-center p-1 bg-muted rounded">
                            <span className="truncate max-w-[calc(100%-70px)]">{file.name} ({(file.size / (1024*1024)).toFixed(2)} MB)</span>
                            <Button type="button" variant="ghost" size="sm" onClick={() => removeFile(file.name)} className="text-destructive hover:text-destructive h-auto py-0.5 px-1.5" disabled={isSubmitting}>Remove</Button>
                        </div>
                        ))}
                    </div>
                )}
              </div>
          </CardContent>
        </Card>
      </form>

      <CardFooter className="flex justify-end gap-4 p-6 border-t mt-6">
          <Button type="button" variant="outline" onClick={() => { form.reset(); setAttachedFilesClient([]); }} disabled={isSubmitting}>
              Reset Form
          </Button>
          <Button type="submit" form="ticketForm" disabled={isSubmitting || isAiLoading} className="min-w-[180px]">
          {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Register Ticket
          </Button>
      </CardFooter>
    </div>
  );
}

    