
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
import { triageTicket, type TriageTicketOutput } from '@/ai/flows/ticket-triage';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2, Save, Send, Wand2 } from 'lucide-react';
import { TICKET_CATEGORIES, TICKET_TYPES, TICKET_REASONS, TICKET_SOURCES, TICKET_SERVICE_PRODUCTS } from '@/config/site';
import { useToast } from '@/hooks/use-toast';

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
  address: z.string().optional(), // Kept in schema, removed from UI
  attachments: z.array(z.object({ name: z.string(), type: z.string(), size: z.number() })).optional(),
});

type TicketFormValues = z.infer<typeof ticketFormSchema>;

export default function CreateTicketPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);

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
      const filesArray = Array.from(event.target.files);
      setAttachedFiles(prev => [...prev, ...filesArray].slice(0, 5)); // Limit to 5 files
      
      const fileMetadata = filesArray.map(file => ({
        name: file.name,
        type: file.type,
        size: file.size,
      })).slice(0,5);
      const currentAttachments = form.getValues("attachments") || [];
      form.setValue("attachments", [...currentAttachments, ...fileMetadata].slice(0,5));
       if (filesArray.length + (form.getValues("attachments") || []).length > 5) {
        toast({
            title: "Attachment Limit Exceeded",
            description: "You can upload a maximum of 5 files.",
            variant: "destructive"
        })
      }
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
  
  if (!user) return <p>Loading user information...</p>;

  return (
    <div className="py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-headline">Register New Ticket</h1>
        <p className="text-muted-foreground">Fill in the details below to create a new support ticket.</p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} id="ticketForm" className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="md:col-span-1">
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

          <Card className="md:col-span-2">
            <CardHeader><CardTitle className="text-lg">Order Details (Optional)</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="orderNumber">Order Number</Label>
                <Input id="orderNumber" {...form.register('orderNumber')} />
              </div>
              <div>
                <Label htmlFor="articleNumber">Article Number</Label>
                <Input id="articleNumber" {...form.register('articleNumber')} />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <CardTitle className="text-lg">Ticket Details &amp; Description</CardTitle>
                <Button type="button" onClick={handleGetAiSuggestions} disabled={isAiLoading} variant="outline" size="sm">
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
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader><CardTitle className="text-lg">Attachments (Optional)</CardTitle></CardHeader>
          <CardContent>
            <div>
                <Label htmlFor="attachments">Upload Files (Max 5)</Label>
                <Input id="attachments" type="file" onChange={handleFileChange} multiple className="cursor-pointer"/>
                <p className="text-xs text-muted-foreground mt-1">Attach relevant files (e.g., images, documents).</p>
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
      </form>

      <CardFooter className="flex justify-end gap-4 p-6 border-t mt-6">
          <Button type="button" variant="outline" onClick={() => { form.reset(); setAttachedFiles([]); }} disabled={isSubmitting}>
              Reset Form
          </Button>
          <Button type="submit" form="ticketForm" disabled={isSubmitting} className="min-w-[180px]">
          {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Register Ticket
          </Button>
          <Button type="submit" form="ticketForm" disabled={isSubmitting} variant="secondary" className="min-w-[220px]">
          {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
          Register & Assign (Mock)
          </Button>
      </CardFooter>
    </div>
  );
}

    