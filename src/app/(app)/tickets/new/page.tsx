'use client';

import React, { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { AiTriage } from '@/components/ticket/AiTriage';
import type { TriageTicketOutput } from '@/ai/flows/ticket-triage';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2, Save, Send } from 'lucide-react';
import { TICKET_CATEGORIES, TICKET_TYPES, TICKET_REASONS, TICKET_SOURCES, TICKET_SERVICE_PRODUCTS } from '@/config/site';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';


const ticketFormSchema = z.object({
  customerName: z.string().min(1, 'Customer name is required'),
  customerPhone: z.string().min(1, 'Customer phone is required'),
  initialDescription: z.string().min(10, 'Initial description must be at least 10 characters'),
  category: z.string().min(1, 'Category is required'),
  type: z.string().min(1, 'Type is required'),
  reason: z.string().min(1, 'Reason is required'),
  orderNumber: z.string().optional(),
  articleNumber: z.string().optional(),
  source: z.string().min(1, 'Source is required'),
  serviceProduct: z.string().min(1, 'Service/Product is required'),
  address: z.string().optional(),
  attachments: z.array(z.object({ name: z.string(), type: z.string(), size: z.number() })).optional(), // For file metadata
  finalDescription: z.string().min(10, 'Final description must be at least 10 characters'),
});

type TicketFormValues = z.infer<typeof ticketFormSchema>;

export default function CreateTicketPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);

  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketFormSchema),
    defaultValues: {
      customerName: '',
      customerPhone: '',
      initialDescription: '',
      category: '',
      type: '',
      reason: '',
      orderNumber: '',
      articleNumber: '',
      source: '',
      serviceProduct: '',
      address: '',
      attachments: [],
      finalDescription: '',
    },
  });

  const initialDescriptionValue = form.watch('initialDescription');
  const finalDescriptionValue = form.watch('finalDescription');

  const handleApplyAiSuggestions = (suggestions: TriageTicketOutput) => {
    form.setValue('category', suggestions.category, { shouldValidate: true });
    form.setValue('type', suggestions.type, { shouldValidate: true });
    form.setValue('reason', suggestions.reason, { shouldValidate: true });
    form.setValue('finalDescription', suggestions.rewrittenDescription, { shouldValidate: true });
    toast({ title: "AI Suggestions Applied", description: "Form fields have been updated with AI suggestions." });
  };
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const filesArray = Array.from(event.target.files);
      setAttachedFiles(prev => [...prev, ...filesArray]);
      
      const fileMetadata = filesArray.map(file => ({
        name: file.name,
        type: file.type,
        size: file.size,
      }));
      const currentAttachments = form.getValues("attachments") || [];
      form.setValue("attachments", [...currentAttachments, ...fileMetadata]);
    }
  };

  const removeFile = (fileName: string) => {
    setAttachedFiles(prev => prev.filter(file => file.name !== fileName));
    const currentAttachments = form.getValues("attachments") || [];
    form.setValue("attachments", currentAttachments.filter(file => file.name !== fileName));
  };


  const onSubmit = async (data: TicketFormValues) => {
    setIsSubmitting(true);
    console.log('Ticket Data:', data);
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1500));
    toast({
      title: 'Ticket Created (Mock)',
      description: `Ticket for ${data.customerName} has been registered.`,
    });
    form.reset();
    setAttachedFiles([]);
    setIsSubmitting(false);
    // router.push('/tickets/my-created'); // Or to the new ticket's detail page
  };
  
  // Set finalDescription to initialDescription if finalDescription is empty and initialDescription changes
  React.useEffect(() => {
    if (initialDescriptionValue && !finalDescriptionValue) {
      form.setValue('finalDescription', initialDescriptionValue);
    }
  }, [initialDescriptionValue, finalDescriptionValue, form]);


  if (!user) return <p>Loading user information...</p>;

  return (
    <div className="container mx-auto py-8">
      <Card className="max-w-4xl mx-auto shadow-xl">
        <CardHeader>
          <CardTitle className="text-3xl font-bold font-headline">Create New Ticket</CardTitle>
          <CardDescription>Fill in the details below to register a new support ticket.</CardDescription>
        </CardHeader>
        <ScrollArea className="h-[calc(100vh-20rem)]"> {/* Adjust height as needed */}
        <CardContent className="p-6">
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Column 1: Customer Info & Initial Description */}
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
                   <div>
                    <Label htmlFor="address">Address (Optional)</Label>
                    <Input id="address" {...form.register('address')} />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle className="text-lg">Issue Details</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="initialDescription">Initial Description (for AI)</Label>
                    <Textarea id="initialDescription" {...form.register('initialDescription')} rows={5} placeholder="Describe the customer's issue here..." />
                    {form.formState.errors.initialDescription && <p className="text-destructive text-sm mt-1">{form.formState.errors.initialDescription.message}</p>}
                  </div>
                   <div>
                    <Label htmlFor="finalDescription">Final Ticket Description</Label>
                    <Textarea id="finalDescription" {...form.register('finalDescription')} rows={7} placeholder="Enter the clear, professional description for the ticket..." />
                    {form.formState.errors.finalDescription && <p className="text-destructive text-sm mt-1">{form.formState.errors.finalDescription.message}</p>}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Column 2: AI Triage & Ticket Details */}
            <div className="space-y-6">
              <AiTriage
                initialDescription={initialDescriptionValue}
                onApplySuggestions={handleApplyAiSuggestions}
              />
              <Card>
                <CardHeader><CardTitle className="text-lg">Ticket Classification</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="category">Category</Label>
                    <Controller
                      name="category"
                      control={form.control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                          <SelectContent>
                            {TICKET_CATEGORIES.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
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
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                          <SelectContent>
                            {TICKET_TYPES.map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}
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
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger><SelectValue placeholder="Select reason" /></SelectTrigger>
                          <SelectContent>
                           {TICKET_REASONS.map(reason => <SelectItem key={reason} value={reason}>{reason}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {form.formState.errors.reason && <p className="text-destructive text-sm mt-1">{form.formState.errors.reason.message}</p>}
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader><CardTitle className="text-lg">Additional Information</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="source">Source</Label>
                    <Controller
                        name="source"
                        control={form.control}
                        render={({ field }) => (
                            <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger><SelectValue placeholder="Select source" /></SelectTrigger>
                            <SelectContent>
                                {TICKET_SOURCES.map(source => <SelectItem key={source} value={source}>{source}</SelectItem>)}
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
                            <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger><SelectValue placeholder="Select service/product" /></SelectTrigger>
                            <SelectContent>
                                {TICKET_SERVICE_PRODUCTS.map(sp => <SelectItem key={sp} value={sp}>{sp}</SelectItem>)}
                            </SelectContent>
                            </Select>
                        )}
                        />
                    {form.formState.errors.serviceProduct && <p className="text-destructive text-sm mt-1">{form.formState.errors.serviceProduct.message}</p>}
                  </div>
                  <div>
                    <Label htmlFor="orderNumber">Order Number (Optional)</Label>
                    <Input id="orderNumber" {...form.register('orderNumber')} />
                  </div>
                  <div>
                    <Label htmlFor="articleNumber">Article Number (Optional)</Label>
                    <Input id="articleNumber" {...form.register('articleNumber')} />
                  </div>
                   <div>
                    <Label htmlFor="attachments">Attachments (Metadata only)</Label>
                    <Input id="attachments" type="file" onChange={handleFileChange} multiple className="cursor-pointer"/>
                     {attachedFiles.length > 0 && (
                        <div className="mt-2 space-y-1 text-sm">
                            {attachedFiles.map(file => (
                            <div key={file.name} className="flex justify-between items-center p-1 bg-muted rounded">
                                <span>{file.name} ({(file.size / 1024).toFixed(1)} KB)</span>
                                <Button type="button" variant="ghost" size="sm" onClick={() => removeFile(file.name)} className="text-destructive hover:text-destructive">Remove</Button>
                            </div>
                            ))}
                        </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </form>
        </CardContent>
        </ScrollArea>
        <CardFooter className="flex justify-end gap-4 p-6 border-t">
            <Button type="button" variant="outline" onClick={() => form.reset()} disabled={isSubmitting}>
                Reset Form
            </Button>
            <Button type="submit" form="ticketForm" onClick={form.handleSubmit(onSubmit)} disabled={isSubmitting} className="min-w-[180px]">
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Register Ticket
            </Button>
            <Button type="submit" form="ticketForm" onClick={form.handleSubmit(onSubmit)} disabled={isSubmitting} variant="secondary" className="min-w-[220px]">
            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Register & Assign (Mock)
            </Button>
        </CardFooter>
      </Card>
    </div>
  );
