
'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from '@/components/ui/card';
import { triageTicket, TriageTicketOutput } from '@/ai/flows/ticket-triage';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2, Save, Wand2, History, ExternalLink, ShieldAlert, Sparkles } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, serverTimestamp, doc, setDoc, query, orderBy, onSnapshot, where, getDocs, Timestamp, runTransaction } from 'firebase/firestore';
import type { Ticket, TicketAttachment, CTIMapping } from '@/types';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { format } from 'date-fns';
import { ref as storageRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage';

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
  const [aiSuggestions, setAiSuggestions] = useState<TriageTicketOutput | null>(null);
  const [attachedFilesClient, setAttachedFilesClient] = useState<File[]>([]);

  const [previousTickets, setPreviousTickets] = useState<Ticket[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchedPhone, setSearchedPhone] = useState<string | null>(null);

  const [sources, setSources] = useState<string[]>([]);
  const [serviceProducts, setServiceProducts] = useState<string[]>([]);
  const [ctiMappings, setCtiMappings] = useState<CTIMapping[]>([]);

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

  const selectedCategory = form.watch('category');
  const selectedType = form.watch('type');
  const customerPhoneValue = form.watch('customerPhone');

  const availableCategories = useMemo(() => {
    return [...new Set(ctiMappings.map(m => m.category).filter(Boolean))].sort();
  }, [ctiMappings]);

  const availableTypes = useMemo(() => {
    if (!selectedCategory) return [];
    return [...new Set(ctiMappings.filter(m => m.category === selectedCategory).map(m => m.type).filter(Boolean))].sort();
  }, [selectedCategory, ctiMappings]);

  const availableReasons = useMemo(() => {
    if (!selectedCategory || !selectedType) return [];
    return [...new Set(ctiMappings.filter(m => m.category === selectedCategory && m.type === selectedType).map(m => m.reason).filter(Boolean))].sort();
  }, [selectedCategory, selectedType, ctiMappings]);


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
    }, 500);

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
    
    const ctiUnsubscribe = onSnapshot(query(collection(db, 'ctiMappings'), orderBy('reason', 'asc')), (snapshot) => {
        const mappings: CTIMapping[] = [];
        snapshot.forEach((doc) => {
            const data = doc.data();
            const mapping = { id: doc.id, ...data } as CTIMapping;
            mappings.push(mapping);
        });
        setCtiMappings(mappings);
    }, (error) => {
        console.error("Error fetching CTI mappings:", error);
        toast({ title: "Error", description: "Could not fetch CTI mappings.", variant: "destructive" });
    });

    const unsubscribers = [
        fetchListItems('ticketSources', setSources),
        fetchListItems('ticketServiceProducts', setServiceProducts),
        ctiUnsubscribe,
    ];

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
    setAiSuggestions(null);
    try {
      const mappingsForAI = ctiMappings.map(m => ({
        category: m.category,
        type: m.type,
        reason: m.reason,
      }));

      const result = await triageTicket({ 
        description: currentDescription,
        ctiMappings: mappingsForAI,
      });
      setAiSuggestions(result);
      toast({
        title: 'AI Suggestions Ready',
        description: 'Review the suggestions below and apply them to the form.',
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

  const handleApplySuggestions = () => {
    if (!aiSuggestions) return;
  
    const applySequentially = async () => {
      // Step 1: Apply description and category immediately.
      form.setValue('description', aiSuggestions.rewrittenDescription, { shouldValidate: true });
      form.setValue('category', aiSuggestions.category, { shouldValidate: true });
  
      // Wait for the next tick of the event loop for React to re-render the 'type' dropdown
      await new Promise(resolve => setTimeout(resolve, 50));
  
      // Step 2: Apply the type.
      form.setValue('type', aiSuggestions.type, { shouldValidate: true });
  
      // Wait again for the 'reason' dropdown to update its options.
      await new Promise(resolve => setTimeout(resolve, 50));
  
      // Step 3: Apply the reason.
      form.setValue('reason', aiSuggestions.reason, { shouldValidate: true });
  
      setAiSuggestions(null);
      toast({
        title: 'Suggestions Applied',
        description: 'The form has been updated with the AI suggestions.',
      });
    };
  
    applySequentially();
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
  
  const createTicketLogic = async (data: TicketFormValues, assignToMe: boolean) => {
    if (!user) {
      toast({ title: 'Authentication Error', description: 'User not found. Please log in.', variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    let newTicketId: string | null = null;

    try {
      await runTransaction(db, async (transaction) => {
        const counterRef = doc(db, 'counters', 'ticketCounter');
        const counterDoc = await transaction.get(counterRef);

        let newTicketNumber = 1;
        const counterData = counterDoc.data();
        if (counterDoc.exists() && counterData && typeof counterData.currentNumber === 'number' && !isNaN(counterData.currentNumber)) {
          newTicketNumber = counterData.currentNumber + 1;
        }

        transaction.set(counterRef, { currentNumber: newTicketNumber }, { merge: true });
        newTicketId = `Ticket-${newTicketNumber.toString().padStart(5, '0')}`;
      });

      if (!newTicketId) {
        throw new Error("Failed to generate a new ticket ID.");
      }

      const finalTicketId = newTicketId;

      const uploadedAttachments: TicketAttachment[] = [];
      const filesToUpload = data.attachments || [];

      const uploadPromises = filesToUpload.map(file => {
        const filePath = `ticket-attachments/${finalTicketId}/${Date.now()}-${file.name.replace(/\s+/g, '_')}`;
        const fileStorageRef = storageRef(storage, filePath);

        return new Promise<TicketAttachment>((resolve, reject) => {
            const uploadTask = uploadBytesResumable(fileStorageRef, file);
            uploadTask.on(
                'state_changed', null,
                (error) => {
                    console.error(`Upload failed for ${file.name}:`, error);
                    toast({ title: 'Upload Failed', description: `Could not upload ${file.name}.`, variant: 'destructive' });
                    reject(error);
                },
                async () => {
                    try {
                        const url = await getDownloadURL(uploadTask.snapshot.ref);
                        resolve({
                            id: `${Date.now()}-${file.name.replace(/\s+/g, '_')}`,
                            name: file.name,
                            type: file.type,
                            size: file.size,
                            downloadURL: url,
                            storagePath: filePath,
                            uploadedAt: new Date().toISOString(),
                        });
                    } catch (getUrlError) {
                        console.error(`Error getting download URL for ${file.name}:`, getUrlError);
                        reject(getUrlError);
                    }
                }
            );
        });
      });

      if (uploadPromises.length > 0) {
        const settledAttachments = await Promise.all(uploadPromises);
        uploadedAttachments.push(...settledAttachments);
      }

      const ticketDocRef = doc(db, 'tickets', finalTicketId);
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
        status: 'Open',
        priority: 'Medium',
        slaStatus: null,
        history: [],
        assignedToUserId: assignToMe ? user.id : null,
        assignedToUserName: assignToMe ? user.name : null,
        assignedToWorkgroupId: null,
      };

      await setDoc(ticketDocRef, ticketData);

      toast({
        title: 'Ticket Created Successfully!',
        description: `Ticket for ${data.customerName} (ID: ${finalTicketId}) has been registered.`,
      });
      form.reset();
      setAttachedFilesClient([]);
      setPreviousTickets([]);
      setSearchedPhone(null);
    } catch (error: any) {
      console.error('Error creating ticket:', error);
      toast({
        title: 'Ticket Creation Failed',
        description: `An error occurred: ${error.message || 'Please check console for details.'}`,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const onSubmit = async (data: TicketFormValues) => {
    await createTicketLogic(data, false);
  };
  
  const handleRegisterAndAssign = async () => {
    const isValid = await form.trigger();
    if (isValid) {
      const data = form.getValues();
      await createTicketLogic(data, true);
    } else {
        toast({
            title: "Validation Error",
            description: "Please fill out all required fields before submitting.",
            variant: "destructive"
        });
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

  if (!isUserLoading && user && !['CSC Agent', 'Supervisor'].includes(user.role)) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-10rem)]">
        <ShieldAlert className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Access Denied</h2>
        <p className="text-muted-foreground">You do not have permission to create tickets.</p>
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
  
  const canAssignToSelf = user && ['CSC Agent', 'Supervisor'].includes(user.role);

  return (
    <div className="py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-headline">Register New Ticket</h1>
        <p className="text-muted-foreground">Fill in the details below to create a new support ticket.</p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} id="ticketForm" className="space-y-0">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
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

                {aiSuggestions && (
                  <div className="mt-4 space-y-4 rounded-lg border bg-secondary/30 p-4">
                      <h4 className="font-semibold text-lg flex items-center"><Sparkles className="mr-2 h-5 w-5 text-primary" /> AI Suggestions</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                              <Label>Suggested Category</Label>
                              <p className="text-sm p-2 bg-background rounded-md">{aiSuggestions.category}</p>
                          </div>
                          <div>
                              <Label>Suggested Type</Label>
                              <p className="text-sm p-2 bg-background rounded-md">{aiSuggestions.type}</p>
                          </div>
                          <div>
                              <Label>Suggested Reason</Label>
                              <p className="text-sm p-2 bg-background rounded-md">{aiSuggestions.reason}</p>
                          </div>
                      </div>
                      <div>
                          <Label>Rewritten Description</Label>
                          <Textarea value={aiSuggestions.rewrittenDescription} readOnly rows={5} className="bg-background" />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                          <Button type="button" variant="ghost" onClick={() => setAiSuggestions(null)}>Discard</Button>
                          <Button type="button" onClick={handleApplySuggestions}>Apply Suggestions</Button>
                      </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                   <div>
                    <Label htmlFor="category">Category</Label>
                    <Controller
                      name="category"
                      control={form.control}
                      render={({ field }) => (
                        <Select 
                          onValueChange={(value) => {
                            field.onChange(value);
                            form.setValue('type', '');
                            form.setValue('reason', '');
                          }} 
                          value={field.value || ''}
                        >
                          <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                          <SelectContent>
                            {availableCategories.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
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
                        <Select 
                          onValueChange={(value) => {
                            field.onChange(value);
                            form.setValue('reason', '');
                          }} 
                          value={field.value || ''}
                          disabled={!selectedCategory || availableTypes.length === 0}
                        >
                          <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                          <SelectContent>
                            {availableTypes.map(typeValue => <SelectItem key={typeValue} value={typeValue}>{typeValue}</SelectItem>)}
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
                        <Select 
                          onValueChange={field.onChange}
                          value={field.value || ''}
                          disabled={!selectedType || availableReasons.length === 0}
                        >
                          <SelectTrigger><SelectValue placeholder="Select reason" /></SelectTrigger>
                          <SelectContent>
                            {availableReasons.map(reasonValue => <SelectItem key={reasonValue} value={reasonValue}>{reasonValue}</SelectItem>)}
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
                    <Label htmlFor="attachments-input">Upload Files (Max ${MAX_FILES} files, up to ${MAX_FILE_SIZE_MB}MB each)</Label>
                    <Input
                        id="attachments-input"
                        type="file"
                        onChange={handleFileChange}
                        multiple
                        className="cursor-pointer"
                        accept="image/jpeg,image/jpg,image/png,image/gif,image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt"
                        disabled={isSubmitting}
                    />
                    <p className="text-xs text-muted-foreground mt-1">Accepted types: images, PDF, DOC, DOCX, XLS, XLSX, TXT.</p>

                    {form.formState.errors.attachments?.message && typeof form.formState.errors.attachments.message === 'string' && (
                      <p className="text-destructive text-sm mt-1">{form.formState.errors.attachments.message}</p>
                    )}
                    {Array.isArray(form.formState.errors.attachments) && form.formState.errors.attachments.map((error, index) => (
                        error && error.message && <p key={`file-err-${index}`} className="text-destructive text-sm mt-1">{error.message}</p>
                    ))}

                    {attachedFilesClient.length > 0 && (
                        <div className="mt-2 space-y-1 text-sm">
                            <p className="font-medium">Selected files ({attachedFilesClient.length}/${MAX_FILES}):</p>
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
          </div>

          <div className="lg:col-span-1 space-y-6">
            <Card className="max-h-[840px] overflow-y-auto">
                <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                    <History className="h-5 w-5 text-primary" />
                    Previous Tickets
                </CardTitle>
                <CardDescription>History for the entered phone number will appear here.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pr-2">
                    {isSearching ? (
                        <div className="flex items-center justify-center h-full">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        </div>
                    ) : !searchedPhone ? (
                        <div className="flex items-center justify-center h-full text-center text-muted-foreground p-4">
                            <p>Enter a phone number to search for previous tickets.</p>
                        </div>
                    ) : previousTickets.length === 0 ? (
                        <div className="flex items-center justify-center h-full text-center text-muted-foreground p-4">
                            <p>No previous tickets found for this number.</p>
                        </div>
                    ) : (
                        <ul className="space-y-3">
                            {previousTickets.map((ticket) => (
                                <li key={ticket.id} className="flex flex-col gap-2 rounded-md border p-3 hover:bg-muted/50">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <p className="font-semibold text-sm">ID: {ticket.id}</p>
                                            <p className="text-xs text-muted-foreground">{format(new Date(ticket.createdAt), 'MMM dd, yyyy')}</p>
                                        </div>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" asChild>
                                            <Link href={`/app/tickets/${ticket.id}`} target="_blank" rel="noopener noreferrer">
                                                <ExternalLink className="h-4 w-4" />
                                            </Link>
                                        </Button>
                                    </div>
                                    <div>
                                        <p className="text-sm">
                                            <strong className="text-muted-foreground">Reason:</strong> {ticket.reason || 'N/A'}
                                        </p>
                                        <div className="text-sm flex items-center gap-2">
                                            <strong className="text-muted-foreground">Status:</strong> 
                                            <Badge variant={ticket.status === 'Resolved' || ticket.status === 'Closed' ? 'outline' : 'default'}>
                                              {ticket.status}
                                            </Badge>
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>
          </div>
        </div>
      </form>

      <CardFooter className="flex justify-end gap-4 p-6 border-t mt-0">
          <Button type="button" variant="outline" onClick={() => { form.reset(); setAttachedFilesClient([]); }} disabled={isSubmitting}>
              Reset Form
          </Button>
          <Button type="submit" form="ticketForm" disabled={isSubmitting || isAiLoading} className="min-w-[150px]">
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Register
          </Button>
          {canAssignToSelf && (
            <Button type="button" onClick={handleRegisterAndAssign} disabled={isSubmitting || isAiLoading} className="min-w-[240px]">
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Register and Assign to Me
            </Button>
          )}
      </CardFooter>
    </div>
  );
}
