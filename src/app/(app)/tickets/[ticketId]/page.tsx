
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { doc, getDoc, updateDoc, arrayUnion, serverTimestamp, Timestamp, collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { ref as storageRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { format } from 'date-fns';

import { db, storage } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import type { Ticket, TicketAttachment, TicketComment, Role } from '@/types';
import { TICKET_STATUSES, TICKET_TYPES, TICKET_CATEGORIES, TICKET_REASONS } from '@/config/site';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  ArrowLeft,
  Paperclip,
  Download,
  Send,
  PlusCircle,
  Loader2,
  ExternalLink,
  MessageSquare,
  User,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Settings2,
  Edit3,
  Trash2
} from 'lucide-react';

const MAX_FILES_PER_UPLOAD = 3;
const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const fileSchema = z.custom<File>((val) => val instanceof File, 'Please upload a file.')
  .refine(
    (file) => file.size <= MAX_FILE_SIZE_BYTES,
    (file) => ({ message: `File "${file.name}" too large. Max ${MAX_FILE_SIZE_MB}MB. Current: ${(file.size / (1024*1024)).toFixed(2)}MB` })
  );

const addAttachmentSchema = z.object({
  newAttachments: z.array(fileSchema).max(MAX_FILES_PER_UPLOAD, `Max ${MAX_FILES_PER_UPLOAD} files per upload.`).optional(),
});
type AddAttachmentFormValues = z.infer<typeof addAttachmentSchema>;

const ticketActionsSchema = z.object({
  comment: z.string().optional(),
  newStatus: z.string().optional(),
  assignedToWorkgroupId: z.string().optional().nullable(),
  // Add other potential actions like changing priority, type, category, reason here if needed
});
type TicketActionsFormValues = z.infer<typeof ticketActionsSchema>;


export default function TicketDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const ticketId = params.ticketId as string;

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [isLoadingTicket, setIsLoadingTicket] = useState(true);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [isSubmittingAttachment, setIsSubmittingAttachment] = useState(false);
  const [attachedFilesClient, setAttachedFilesClient] = useState<File[]>([]);
  const [workgroups, setWorkgroups] = useState<string[]>([]);

  const attachmentForm = useForm<AddAttachmentFormValues>({
    resolver: zodResolver(addAttachmentSchema),
    defaultValues: { newAttachments: [] },
  });

  const actionsForm = useForm<TicketActionsFormValues>({
    resolver: zodResolver(ticketActionsSchema),
    defaultValues: {
      comment: '',
      newStatus: '',
      assignedToWorkgroupId: '',
    },
  });

  const fetchTicket = useCallback(async () => {
    if (!ticketId) {
      setIsLoadingTicket(false);
      toast({ title: 'Error', description: 'Ticket ID is missing.', variant: 'destructive' });
      router.push('/app/overview'); // Or some error page
      return;
    }
    setIsLoadingTicket(true);
    try {
      const ticketDocRef = doc(db, 'tickets', ticketId);
      const ticketDocSnap = await getDoc(ticketDocRef);

      if (ticketDocSnap.exists()) {
        const data = ticketDocSnap.data() as Omit<Ticket, 'id' | 'createdAt' | 'updatedAt'> & { createdAt: Timestamp; updatedAt: Timestamp };
        setTicket({
          id: ticketDocSnap.id,
          ...data,
          createdAt: data.createdAt.toDate().toISOString(),
          updatedAt: data.updatedAt.toDate().toISOString(),
          resolvedAt: data.resolvedAt ? (data.resolvedAt as any instanceof Timestamp ? (data.resolvedAt as any).toDate().toISOString() : data.resolvedAt) : null,
          closedAt: data.closedAt ? (data.closedAt as any instanceof Timestamp ? (data.closedAt as any).toDate().toISOString() : data.closedAt) : null,
          slaDueDate: data.slaDueDate ? (data.slaDueDate as any instanceof Timestamp ? (data.slaDueDate as any).toDate().toISOString() : data.slaDueDate) : null,
        });
        actionsForm.reset({ // Set initial values for actions form
          newStatus: data.status || '',
          assignedToWorkgroupId: data.assignedToWorkgroupId || '',
        });
      } else {
        toast({ title: 'Ticket Not Found', description: `Ticket with ID ${ticketId} does not exist.`, variant: 'destructive' });
        setTicket(null);
      }
    } catch (error) {
      console.error('Error fetching ticket:', error);
      toast({ title: 'Error Fetching Ticket', description: 'Could not load ticket data.', variant: 'destructive' });
    } finally {
      setIsLoadingTicket(false);
    }
  }, [ticketId, toast, router, actionsForm]);

  useEffect(() => {
    fetchTicket();
  }, [fetchTicket]);

  useEffect(() => {
    const workgroupUnsubscribe = onSnapshot(
      query(collection(db, 'workgroups'), orderBy('name', 'asc')),
      (snapshot) => {
        setWorkgroups(snapshot.docs.map((doc) => doc.data().name));
      },
      (error) => {
        console.error('Error fetching workgroups:', error);
        toast({
          title: 'Error',
          description: 'Could not fetch workgroups.',
          variant: 'destructive',
        });
      }
    );

    return () => workgroupUnsubscribe();
  }, [toast]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const newFilesArray = Array.from(event.target.files);
      const currentFiles = attachedFilesClient;
      let allValidFiles: File[] = [];

      for (const file of newFilesArray) {
        const validation = fileSchema.safeParse(file);
        if (validation.success) {
          allValidFiles.push(file);
        } else {
          toast({ title: "Invalid File", description: validation.error.errors[0].message, variant: "destructive" });
        }
      }

      const combined = [...currentFiles, ...allValidFiles];
      if (combined.length > MAX_FILES_PER_UPLOAD) {
        toast({ title: "Too Many Files", description: `You can upload a maximum of ${MAX_FILES_PER_UPLOAD} files at a time.`, variant: "destructive" });
        setAttachedFilesClient(combined.slice(0, MAX_FILES_PER_UPLOAD));
        attachmentForm.setValue('newAttachments', combined.slice(0, MAX_FILES_PER_UPLOAD), { shouldValidate: true });
      } else {
        setAttachedFilesClient(combined);
        attachmentForm.setValue('newAttachments', combined, { shouldValidate: true });
      }
      event.target.value = ''; // Reset file input
    }
  };
  
  const removeFile = (fileNameToRemove: string) => {
    const updatedFiles = attachedFilesClient.filter(file => file.name !== fileNameToRemove);
    setAttachedFilesClient(updatedFiles);
    attachmentForm.setValue("newAttachments", updatedFiles, { shouldValidate: true });
  };

  const onAddAttachmentsSubmit = async (data: AddAttachmentFormValues) => {
    if (!user || !ticket) {
      toast({ title: 'Error', description: 'User or ticket data not available.', variant: 'destructive' });
      return;
    }
    if (!data.newAttachments || data.newAttachments.length === 0) {
        toast({ title: 'No Files Selected', description: 'Please choose files to attach.', variant: 'destructive' });
        return;
    }

    setIsSubmittingAttachment(true);
    const uploadedAttachments: TicketAttachment[] = [];
    const historyEntryContent: string[] = [];

    try {
      for (const file of data.newAttachments) {
        const filePath = `ticket-attachments/${ticket.id}/${Date.now()}-${file.name.replace(/\s+/g, '_')}`;
        const fileStorageRef = storageRef(storage, filePath);
        toast({ title: 'Uploading...', description: `Starting upload for ${file.name}` });
        
        const uploadTask = uploadBytesResumable(fileStorageRef, file);
        
        await new Promise<void>((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            (snapshot) => { /* Progress can be handled here */ },
            (error) => {
              console.error(`Upload failed for ${file.name}:`, error);
              toast({ title: 'Upload Failed', description: `Could not upload ${file.name}. Error: ${error.code}`, variant: 'destructive' });
              reject(error);
            },
            async () => {
              const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
              uploadedAttachments.push({
                id: `${Date.now()}-${file.name.replace(/\s+/g, '_')}`,
                name: file.name,
                type: file.type,
                size: file.size,
                downloadURL: downloadURL,
                storagePath: filePath,
                uploadedAt: new Date().toISOString(),
              });
              historyEntryContent.push(file.name);
              toast({ title: 'Uploaded!', description: `${file.name} uploaded successfully.`});
              resolve();
            }
          );
        });
      }

      if (uploadedAttachments.length > 0) {
        const ticketDocRef = doc(db, 'tickets', ticket.id);
        await updateDoc(ticketDocRef, {
          attachments: arrayUnion(...uploadedAttachments),
          history: arrayUnion({
            id: crypto.randomUUID(),
            userId: user.id,
            userName: user.name,
            comment: `Attached file(s): ${historyEntryContent.join(', ')}`,
            createdAt: new Date().toISOString(),
            isInternal: false, // Or true if attachments are considered internal updates
            type: 'attachment_added',
          }),
          updatedAt: serverTimestamp(),
        });
        toast({ title: 'Attachments Added', description: 'New attachments have been added to the ticket.' });
        attachmentForm.reset();
        setAttachedFilesClient([]);
        fetchTicket(); // Refresh ticket data
      }
    } catch (error) {
      console.error('Error adding attachments:', error);
      toast({ title: 'Error Adding Attachments', description: 'Could not add attachments. Please try again.', variant: 'destructive' });
    } finally {
      setIsSubmittingAttachment(false);
    }
  };

  const onActionSubmit = async (data: TicketActionsFormValues) => {
    if (!user || !ticket) {
      toast({ title: 'Error', description: 'User or ticket data not available.', variant: 'destructive' });
      return;
    }
    if (!data.comment && !data.newStatus && data.assignedToWorkgroupId === (ticket.assignedToWorkgroupId || '')) {
      toast({ title: 'No Action Specified', description: 'Please provide a comment, select a new status, or assign a workgroup.', variant: 'destructive' });
      return;
    }

    setIsSubmittingAction(true);
    const ticketDocRef = doc(db, 'tickets', ticket.id);
    const updates: Partial<Ticket> & { updatedAt: any, history?: any } = { updatedAt: serverTimestamp() };
    const historyEntries: TicketComment[] = [];
    let actionDescription = "Ticket updated: ";
    const changesMade: string[] = [];


    if (data.comment && data.comment.trim() !== '') {
      historyEntries.push({
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        comment: data.comment.trim(),
        createdAt: new Date().toISOString(),
        isInternal: false, // Or based on a checkbox
        type: 'comment',
      });
      changesMade.push('comment added');
    }

    if (data.newStatus && data.newStatus !== ticket.status) {
      updates.status = data.newStatus as Ticket['status'];
      historyEntries.push({
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        comment: `Status changed from ${ticket.status} to ${data.newStatus}.`,
        createdAt: new Date().toISOString(),
        isInternal: true,
        type: 'status_change',
      });
      changesMade.push(`status set to ${data.newStatus}`);
    }
    
    if (data.assignedToWorkgroupId !== undefined && data.assignedToWorkgroupId !== (ticket.assignedToWorkgroupId || null) ) {
      updates.assignedToWorkgroupId = data.assignedToWorkgroupId; // Can be null
      updates.assignedToUserId = null; // Clear user assignment if group is changed
      const oldWorkgroup = ticket.assignedToWorkgroupId || 'None';
      const newWorkgroup = data.assignedToWorkgroupId || 'None';
      historyEntries.push({
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        comment: `Workgroup changed from ${oldWorkgroup} to ${newWorkgroup}. User assignment cleared.`,
        createdAt: new Date().toISOString(),
        isInternal: true,
        type: 'assignment_change',
      });
      changesMade.push(`workgroup assigned to ${newWorkgroup}`);
    }

    try {
      if (historyEntries.length > 0) {
        updates.history = arrayUnion(...historyEntries);
      }
      if(Object.keys(updates).length > 1) { // more than just updatedAt
        await updateDoc(ticketDocRef, updates);
        toast({ title: 'Ticket Updated', description: `${actionDescription} ${changesMade.join(', ')}.` });
      }

      actionsForm.reset({ comment: '', newStatus: updates.status || ticket.status, assignedToWorkgroupId: updates.assignedToWorkgroupId === null ? '' : (updates.assignedToWorkgroupId || ticket.assignedToWorkgroupId) });
      fetchTicket(); // Refresh ticket data
    } catch (error) {
      console.error('Error updating ticket:', error);
      toast({ title: 'Update Failed', description: 'Could not update ticket. Please try again.', variant: 'destructive' });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const getSlaBadgeVariant = (slaStatus: Ticket['slaStatus']): 'default' | 'destructive' | 'secondary' | 'outline' => {
    if (slaStatus === 'Breached') return 'destructive';
    if (slaStatus === 'At Risk') return 'secondary'; // Yellow-ish, using secondary for now
    if (slaStatus === 'Met' || slaStatus === 'On Track') return 'default'; // Green-ish, using default
    return 'outline';
  };

  if (isLoadingTicket) {
    return (
      <div className="flex justify-center items-center h-[calc(100vh-theme(spacing.16))]">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="ml-4 text-lg">Loading ticket details...</p>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="flex flex-col justify-center items-center h-[calc(100vh-theme(spacing.16))]">
        <ShieldAlert className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Ticket Not Found</h2>
        <p className="text-muted-foreground mb-6">The ticket you are looking for does not exist or could not be loaded.</p>
        <Button asChild variant="outline">
          <Link href="/app/overview"><ArrowLeft className="mr-2 h-4 w-4" /> Back to Overview</Link>
        </Button>
      </div>
    );
  }
  
  const displayDate = (dateInput: string | Timestamp | undefined | null, includeTime = true): string => {
    if (!dateInput) return 'N/A';
    const date = dateInput instanceof Timestamp ? dateInput.toDate() : new Date(dateInput);
    if (isNaN(date.getTime())) return 'Invalid Date';
    return format(date, includeTime ? 'MMM dd, yyyy HH:mm' : 'MMM dd, yyyy');
  };


  return (
    <div className="container mx-auto py-6 px-4 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold font-headline flex items-center">
            Ticket Details: <Badge variant="outline" className="ml-3 text-xl px-3 py-1">{ticket.id.substring(0, 8).toUpperCase()}</Badge>
          </h1>
          <p className="text-muted-foreground">
            Viewing details for ticket created on {displayDate(ticket.createdAt)}. Last updated: {displayDate(ticket.updatedAt)}.
          </p>
        </div>
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="shadow-lg">
            <CardHeader><CardTitle className="text-xl">Customer &amp; Order Information</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <div><strong className="text-muted-foreground">Customer:</strong> {ticket.customerName}</div>
              <div><strong className="text-muted-foreground">Phone:</strong> {ticket.customerPhone}</div>
              <div><strong className="text-muted-foreground">Order #:</strong> {ticket.orderNumber || 'N/A'}</div>
              <div><strong className="text-muted-foreground">Article #:</strong> {ticket.articleNumber || 'N/A'}</div>
              <div className="md:col-span-2"><strong className="text-muted-foreground">Address:</strong> {ticket.address || 'N/A'}</div>
            </CardContent>
          </Card>

          <Card className="shadow-lg">
            <CardHeader><CardTitle className="text-xl">Ticket Details</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                <div><strong className="text-muted-foreground">Category:</strong> {ticket.category}</div>
                <div><strong className="text-muted-foreground">Type:</strong> {ticket.type}</div>
                <div><strong className="text-muted-foreground">Reason:</strong> {ticket.reason}</div>
                <div><strong className="text-muted-foreground">Status:</strong> <Badge variant={ticket.status === "Resolved" || ticket.status === "Closed" ? "outline" : "default"}>{ticket.status}</Badge></div>
                <div><strong className="text-muted-foreground">Assigned To:</strong> {ticket.assignedToUserId || 'N/A'}</div>
                <div><strong className="text-muted-foreground">Current Workgroup:</strong> {ticket.assignedToWorkgroupId || 'N/A'}</div>
                <div><strong className="text-muted-foreground">SLA Due Date:</strong> {displayDate(ticket.slaDueDate)}</div>
                <div>
                    <strong className="text-muted-foreground">SLA Status:</strong>
                    {ticket.slaStatus ? <Badge variant={getSlaBadgeVariant(ticket.slaStatus)}>{ticket.slaStatus}</Badge> : 'N/A'}
                </div>
                <div><strong className="text-muted-foreground">Service/Product:</strong> {ticket.serviceProduct || 'N/A'}</div>
                <div><strong className="text-muted-foreground">Source:</strong> {ticket.source || 'N/A'}</div>
            </CardContent>
          </Card>

          <Card className="shadow-lg">
            <CardHeader><CardTitle className="text-xl">Description</CardTitle></CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm">{ticket.description}</p>
            </CardContent>
          </Card>

          <Card className="shadow-lg">
            <CardHeader><CardTitle className="text-xl flex items-center"><Paperclip className="mr-2 h-5 w-5 text-primary" /> Attachments ({ticket.attachments?.length || 0})</CardTitle></CardHeader>
            <CardContent>
              {ticket.attachments && ticket.attachments.length > 0 ? (
                <ul className="space-y-2">
                  {ticket.attachments.map((att) => (
                    <li key={att.id} className="flex justify-between items-center p-2 border rounded-md hover:bg-muted/50 text-sm">
                      <div className="flex items-center gap-2">
                        <Paperclip className="h-4 w-4 text-muted-foreground" />
                        <a href={att.downloadURL} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium truncate max-w-xs sm:max-w-md">
                          {att.name}
                        </a>
                        <span className="text-xs text-muted-foreground">({(att.size / 1024).toFixed(2)} KB)</span>
                      </div>
                      <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                        <a href={att.downloadURL} target="_blank" download={att.name} title={`Download ${att.name}`}>
                          <Download className="h-4 w-4" />
                        </a>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">No attachments for this ticket.</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="shadow-lg sticky top-20"> {/* Sticky for actions */}
            <CardHeader><CardTitle className="text-xl flex items-center"><Settings2 className="mr-2 h-5 w-5 text-primary"/> Actions</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={actionsForm.handleSubmit(onActionSubmit)} className="space-y-4">
                <div>
                  <Label htmlFor="assignedToWorkgroupId">Assign Workgroup</Label>
                  <Controller
                    name="assignedToWorkgroupId"
                    control={actionsForm.control}
                    render={({ field }) => (
                      <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'}>
                        <SelectTrigger id="assignedToWorkgroupId">
                          <SelectValue placeholder="Select workgroup..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">-- Unassign --</SelectItem>
                          {workgroups.map(wg => <SelectItem key={wg} value={wg}>{wg}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <div>
                  <Label htmlFor="comment">Update / Comment</Label>
                  <Textarea
                    id="comment"
                    {...actionsForm.register('comment')}
                    placeholder="Add an update or internal comment..."
                    rows={4}
                  />
                </div>
                <div>
                  <Label htmlFor="newStatus">Update Status</Label>
                  <Controller
                    name="newStatus"
                    control={actionsForm.control}
                    render={({ field }) => (
                      <Select onValueChange={field.onChange} value={field.value || ''}>
                        <SelectTrigger id="newStatus">
                          <SelectValue placeholder="Select new status..." />
                        </SelectTrigger>
                        <SelectContent>
                          {TICKET_STATUSES.map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isSubmittingAction}>
                  {isSubmittingAction ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                  Submit Update
                </Button>
              </form>
            </CardContent>
          </Card>
          
           <Card className="shadow-lg">
            <CardHeader><CardTitle className="text-xl flex items-center"><MessageSquare className="mr-2 h-5 w-5 text-primary"/> Ticket History</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[300px] pr-4">
                {ticket.history && ticket.history.length > 0 ? (
                  <div className="space-y-4">
                    {ticket.history.slice().reverse().map((entry, index) => ( // Display newest first
                      <div key={entry.id || index} className="p-3 bg-muted/30 rounded-md border relative">
                         <div className="flex items-start space-x-3">
                            <Avatar className="h-8 w-8 border">
                                <AvatarImage src={`https://placehold.co/40x40.png?text=${entry.userName?.charAt(0) || 'S'}`} data-ai-hint="user avatar" />
                                <AvatarFallback>{entry.userName?.charAt(0) || 'S'}</AvatarFallback>
                            </Avatar>
                            <div>
                                <p className="text-xs font-semibold">
                                {entry.userName || 'System'}
                                <span className="text-muted-foreground font-normal ml-2">{displayDate(entry.createdAt)}</span>
                                </p>
                                <p className="text-sm mt-0.5 whitespace-pre-wrap">{entry.comment}</p>
                                {entry.isInternal && <Badge variant="outline" className="mt-1 text-xs">Internal Note</Badge>}
                            </div>
                        </div>
                         <div className="absolute top-2 right-2">
                            {entry.type === 'comment' && <MessageSquare className="h-4 w-4 text-muted-foreground" title="Comment" />}
                            {entry.type === 'status_change' && <Edit3 className="h-4 w-4 text-muted-foreground" title="Status Change" />}
                            {entry.type === 'assignment_change' && <User className="h-4 w-4 text-muted-foreground" title="Assignment Change"/>}
                            {entry.type === 'attachment_added' && <Paperclip className="h-4 w-4 text-muted-foreground" title="Attachment Added"/>}
                            {!entry.type && <Settings2 className="h-4 w-4 text-muted-foreground" title="System Event"/>}
                         </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center border-2 border-dashed rounded-md">
                    <p className="text-muted-foreground text-center">No history events for this ticket yet.</p>
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>

          <Card className="shadow-lg">
            <CardHeader><CardTitle className="text-xl flex items-center"><PlusCircle className="mr-2 h-5 w-5 text-primary"/> Add New Attachment</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={attachmentForm.handleSubmit(onAddAttachmentsSubmit)} className="space-y-4">
                <div>
                  <Label htmlFor="newAttachments">Upload Files (Max {MAX_FILES_PER_UPLOAD}, {MAX_FILE_SIZE_MB}MB each)</Label>
                  <Input
                    id="newAttachments"
                    type="file"
                    multiple
                    onChange={handleFileChange}
                    className="cursor-pointer"
                    accept="image/jpeg,image/jpg,image/png,image/gif,image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt"
                    disabled={isSubmittingAttachment}
                  />
                  {attachmentForm.formState.errors.newAttachments?.message && <p className="text-destructive text-sm mt-1">{attachmentForm.formState.errors.newAttachments.message}</p>}
                  {Array.isArray(attachmentForm.formState.errors.newAttachments) && attachmentForm.formState.errors.newAttachments.map((error, index) => (
                      error && error.message && <p key={`file-err-${index}`} className="text-destructive text-sm mt-1">{error.message}</p>
                  ))}

                   {attachedFilesClient.length > 0 && (
                    <div className="mt-2 space-y-1 text-sm">
                        <p className="font-medium">Selected files ({attachedFilesClient.length}/{MAX_FILES_PER_UPLOAD}):</p>
                        {attachedFilesClient.map(file => (
                        <div key={file.name + '-' + file.lastModified} className="flex justify-between items-center p-1 bg-muted rounded">
                            <span className="truncate max-w-[calc(100%-70px)]">{file.name} ({(file.size / (1024*1024)).toFixed(2)} MB)</span>
                            <Button type="button" variant="ghost" size="sm" onClick={() => removeFile(file.name)} className="text-destructive hover:text-destructive h-auto py-0.5 px-1.5" disabled={isSubmittingAttachment}>Remove</Button>
                        </div>
                        ))}
                    </div>
                  )}
                </div>
                 <Button type="submit" className="w-full" disabled={isSubmittingAttachment || attachedFilesClient.length === 0}>
                  {isSubmittingAttachment ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Paperclip className="mr-2 h-4 w-4" />}
                  Add Selected Attachments
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

    