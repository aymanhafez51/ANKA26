
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { doc, getDoc, updateDoc, arrayUnion, serverTimestamp, Timestamp, collection, query, where, orderBy, onSnapshot, getDocs, addDoc } from 'firebase/firestore';
import { ref as storageRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { format } from 'date-fns';

import { db, storage } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import type { Ticket, TicketAttachment, TicketComment, CustomerSatisfactionStatus, TicketStatus, User as AppUser } from '@/types';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  Paperclip,
  Download,
  Send,
  PlusCircle,
  Loader2,
  MessageSquare,
  User,
  ShieldAlert,
  CheckCircle2,
  Settings2,
  Edit3,
  Star,
  Save,
  Calendar as CalendarIcon,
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

const assignmentSchema = z.object({
    assignedToUserId: z.string().optional().nullable(),
});
type AssignmentFormValues = z.infer<typeof assignmentSchema>;

const ticketActionsSchema = z.object({
  comment: z.string().optional(),
  updateType: z.string().optional(),
  assignedToWorkgroupId: z.string().optional().nullable(),
  resolutionDate: z.date().optional().nullable(),
});
type TicketActionsFormValues = z.infer<typeof ticketActionsSchema>;

const resolutionFeedbackSchema = z.object({
  customerSatisfaction: z.enum(['Satisfied', 'Not Satisfied', 'Not Reachable'], {
    required_error: "Customer satisfaction status is required to close the ticket."
  }),
  closerFeedback: z.string().optional(),
});
type ResolutionFeedbackFormValues = z.infer<typeof resolutionFeedbackSchema>;

async function createTicketUpdateNotification(
  ticketId: string,
  ticketData: Ticket,
  author: AppUser,
  message: string,
) {
  try {
    const notifiedUserIds = new Set<string>();
    const createNotificationPayload = {
      title: `Update on Ticket ${ticketId.substring(0,12)}`,
      description: message,
      link: `/app/tickets/${ticketId}`,
      type: 'ticket' as const,
    };

    if (ticketData.assignedToUserId && ticketData.assignedToUserId !== author.id) {
      notifiedUserIds.add(ticketData.assignedToUserId);
    }

    if (ticketData.assignedToWorkgroupId) {
      const usersInWorkgroupQuery = query(collection(db, 'users'), where('workgroup', '==', ticketData.assignedToWorkgroupId));
      const querySnapshot = await getDocs(usersInWorkgroupQuery);
      querySnapshot.forEach((doc) => {
        const memberId = doc.id;
        if (memberId !== author.id) {
          notifiedUserIds.add(memberId);
        }
      });
    }

    for (const userId of notifiedUserIds) {
      await addDoc(collection(db, 'notifications'), {
        ...createNotificationPayload,
        userId: userId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.error("Error creating ticket update notification:", error);
    // Optionally toast an error to the user who triggered it, though they may not care.
  }
}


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
  const [isSubmittingResolution, setIsSubmittingResolution] = useState(false);
  const [isSubmittingAssignment, setIsSubmittingAssignment] = useState(false);
  const [attachedFilesClient, setAttachedFilesClient] = useState<File[]>([]);
  const [workgroups, setWorkgroups] = useState<string[]>([]);
  const [assignableUsers, setAssignableUsers] = useState<Pick<AppUser, 'id' | 'name'>[]>([]);

  const canCloseTicket = user && ['Admin', 'Supervisor', 'CSC Agent'].includes(user.role);
  const canReassign = user && ['Supervisor', 'Admin'].includes(user.role);

  const attachmentForm = useForm<AddAttachmentFormValues>({
    resolver: zodResolver(addAttachmentSchema),
    defaultValues: { newAttachments: [] },
  });

  const assignmentForm = useForm<AssignmentFormValues>({
    resolver: zodResolver(assignmentSchema),
    defaultValues: {
      assignedToUserId: '',
    },
  });

  const actionsForm = useForm<TicketActionsFormValues>({
    resolver: zodResolver(ticketActionsSchema),
    defaultValues: {
      comment: '',
      updateType: '',
      assignedToWorkgroupId: '',
      resolutionDate: null,
    },
  });
  
  const resolutionForm = useForm<ResolutionFeedbackFormValues>({
    resolver: zodResolver(resolutionFeedbackSchema),
    defaultValues: {
      customerSatisfaction: undefined,
      closerFeedback: '',
    },
  });

  const updateTypeWatcher = actionsForm.watch('updateType');
  
  useEffect(() => {
    if (updateTypeWatcher === 'Resolve') {
      actionsForm.setValue('resolutionDate', new Date());
    } else {
      actionsForm.setValue('resolutionDate', null);
    }
  }, [updateTypeWatcher, actionsForm]);

  const fetchTicket = useCallback(async () => {
    if (!ticketId) {
      setIsLoadingTicket(false);
      toast({ title: 'Error', description: 'Ticket ID is missing.', variant: 'destructive' });
      router.push('/app/overview');
      return;
    }
    setIsLoadingTicket(true);
    try {
      const ticketDocRef = doc(db, 'tickets', ticketId);
      const ticketDocSnap = await getDoc(ticketDocRef);

      if (ticketDocSnap.exists()) {
        const data = ticketDocSnap.data() as Omit<Ticket, 'id' | 'createdAt' | 'updatedAt'> & { createdAt: Timestamp; updatedAt: Timestamp };
        const ticketData: Ticket = {
          id: ticketDocSnap.id,
          ...data,
          createdAt: data.createdAt.toDate().toISOString(),
          updatedAt: data.updatedAt.toDate().toISOString(),
          resolvedAt: data.resolvedAt ? (data.resolvedAt as any instanceof Timestamp ? (data.resolvedAt as any).toDate().toISOString() : data.resolvedAt) : null,
          closedAt: data.closedAt ? (data.closedAt as any instanceof Timestamp ? (data.closedAt as any).toDate().toISOString() : data.closedAt) : null,
          slaDueDate: data.slaDueDate ? (data.slaDueDate as any instanceof Timestamp ? (data.slaDueDate as any).toDate().toISOString() : data.slaDueDate) : null,
        };
        setTicket(ticketData);
        actionsForm.reset({
          updateType: '',
          assignedToWorkgroupId: data.assignedToWorkgroupId || '',
        });
        assignmentForm.reset({
          assignedToUserId: data.assignedToUserId || '',
        });
        if(ticketData.customerSatisfaction) {
          resolutionForm.setValue('customerSatisfaction', ticketData.customerSatisfaction);
        }
        if(ticketData.closerFeedback) {
            resolutionForm.setValue('closerFeedback', ticketData.closerFeedback);
        }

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
  }, [ticketId, toast, router, actionsForm, assignmentForm, resolutionForm]);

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
        toast({ title: 'Error', description: 'Could not fetch workgroups.', variant: 'destructive' });
      }
    );
    
    const usersQuery = query(collection(db, 'users'), where('role', '==', 'CSC Agent'));
    const usersUnsubscribe = onSnapshot(usersQuery, (snapshot) => {
        const users = snapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name as string }));
        setAssignableUsers(users);
    }, (error) => {
        console.error("Error fetching users:", error);
        toast({ title: 'Error', description: 'Could not fetch CSC Agent list.', variant: 'destructive' });
    });

    return () => {
      workgroupUnsubscribe();
      usersUnsubscribe();
    }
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
      event.target.value = '';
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
            (snapshot) => {},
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
        const historyComment = `Attached file(s): ${historyEntryContent.join(', ')}`;
        await updateDoc(ticketDocRef, {
          attachments: arrayUnion(...uploadedAttachments),
          history: arrayUnion({
            id: crypto.randomUUID(),
            userId: user.id,
            userName: user.name,
            comment: historyComment,
            createdAt: new Date().toISOString(),
            isInternal: false,
            type: 'attachment_added',
          }),
          updatedAt: serverTimestamp(),
        });

        await createTicketUpdateNotification(ticket.id, ticket, user, `${user.name} added attachments.`);

        toast({ title: 'Attachments Added', description: 'New attachments have been added to the ticket.' });
        attachmentForm.reset();
        setAttachedFilesClient([]);
        fetchTicket();
      }
    } catch (error) {
      console.error('Error adding attachments:', error);
      toast({ title: 'Error Adding Attachments', description: 'Could not add attachments. Please try again.', variant: 'destructive' });
    } finally {
      setIsSubmittingAttachment(false);
    }
  };

  const onAssignmentSubmit = async (data: AssignmentFormValues) => {
    if (!user || !ticket || !canReassign) {
      toast({ title: 'Error', description: 'Permission denied or data not available.', variant: 'destructive' });
      return;
    }

    if (data.assignedToUserId === (ticket.assignedToUserId || null)) {
      toast({ title: 'No Change', description: 'Ticket is already assigned to this agent.' });
      return;
    }
    
    setIsSubmittingAssignment(true);
    const ticketDocRef = doc(db, 'tickets', ticket.id);
    const newAgent = data.assignedToUserId ? assignableUsers.find(u => u.id === data.assignedToUserId) : null;
    
    const updates: { [key: string]: any } = {
      assignedToUserId: newAgent?.id || null,
      assignedToUserName: newAgent?.name || null,
      assignedToWorkgroupId: null, // Exclusive assignment
      updatedAt: serverTimestamp(),
    };
    
    const updatedTicketData: Ticket = {
      ...ticket,
      assignedToUserId: updates.assignedToUserId,
      assignedToUserName: updates.assignedToUserName,
      assignedToWorkgroupId: updates.assignedToWorkgroupId,
    };

    const oldAssignee = ticket.assignedToUserName || `Workgroup: ${ticket.assignedToWorkgroupId}` || 'Unassigned';
    const newAssignee = newAgent?.name || 'Unassigned';
    const historyComment = `Assignment changed from ${oldAssignee} to ${newAssignee}.`;

    const historyEntry = {
      id: crypto.randomUUID(),
      userId: user.id,
      userName: user.name,
      comment: historyComment,
      createdAt: new Date().toISOString(),
      isInternal: true,
      type: 'assignment_change' as const,
    };
    updates.history = arrayUnion(historyEntry);

    try {
      await updateDoc(ticketDocRef, updates);
      
      const notificationMessage = `Ticket assigned to ${newAssignee} by ${user.name}.`;
      await createTicketUpdateNotification(ticket.id, updatedTicketData, user, notificationMessage);
      
      toast({ title: 'Agent Assigned', description: `Ticket assigned to ${newAssignee}.` });
      fetchTicket();
    } catch (error) {
      console.error('Error assigning agent:', error);
      toast({ title: 'Assignment Failed', description: 'Could not assign agent. Please try again.', variant: 'destructive' });
    } finally {
      setIsSubmittingAssignment(false);
    }
  };

  const onActionSubmit = async (data: TicketActionsFormValues) => {
    if (!user || !ticket) {
      toast({ title: 'Error', description: 'User or ticket data not available.', variant: 'destructive' });
      return;
    }

    const workgroupAssignmentChanged = data.assignedToWorkgroupId !== (ticket.assignedToWorkgroupId || '');
    const noActionTaken = !data.comment?.trim() && !data.updateType && !workgroupAssignmentChanged;

    if (noActionTaken) {
      toast({ title: 'No Action Specified', description: 'Please provide a comment, select an update type, or change workgroup.', variant: 'destructive' });
      return;
    }

    setIsSubmittingAction(true);
    const ticketDocRef = doc(db, 'tickets', ticket.id);
    const updates: { [key: string]: any } = { updatedAt: serverTimestamp() };
    const historyEntries: TicketComment[] = [];
    let notificationMessage = '';
    
    const updatedTicketData = { ...ticket };

    if (data.comment && data.comment.trim() !== '') {
      historyEntries.push({
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        comment: data.comment.trim(),
        createdAt: new Date().toISOString(),
        isInternal: false,
        type: 'comment',
      });
      notificationMessage = `${user.name} commented: "${data.comment.trim()}"`;
    }

    if (data.updateType === 'Resolve' && ticket.status !== 'Resolved') {
      updates.status = 'Resolved' as TicketStatus;
      updates.resolvedAt = data.resolutionDate ? Timestamp.fromDate(data.resolutionDate) : serverTimestamp();
      updatedTicketData.status = updates.status;
      const resolutionDateStr = data.resolutionDate ? format(data.resolutionDate, 'PPP') : 'now';
      const statusComment = `Status changed from ${ticket.status} to Resolved on ${resolutionDateStr}.`;
      historyEntries.push({
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        comment: statusComment,
        createdAt: new Date().toISOString(),
        isInternal: true,
        type: 'status_change',
      });
      notificationMessage = notificationMessage ? notificationMessage : statusComment;
    }
    
    if (workgroupAssignmentChanged) {
        updates.assignedToWorkgroupId = data.assignedToWorkgroupId || null;
        updates.assignedToUserId = null;
        updates.assignedToUserName = null;
        updatedTicketData.assignedToWorkgroupId = updates.assignedToWorkgroupId;
        updatedTicketData.assignedToUserId = null;
        updatedTicketData.assignedToUserName = null;


        const oldAssignee = ticket.assignedToUserName || `Workgroup: ${ticket.assignedToWorkgroupId}` || 'Unassigned';
        const newWorkgroup = data.assignedToWorkgroupId || 'Unassigned';
        const workgroupComment = `Assignment changed from ${oldAssignee} to Workgroup: ${newWorkgroup}.`;
        historyEntries.push({
            id: crypto.randomUUID(),
            userId: user.id,
            userName: user.name,
            comment: workgroupComment,
            createdAt: new Date().toISOString(),
            isInternal: true,
            type: 'assignment_change',
        });
        notificationMessage = notificationMessage ? notificationMessage : workgroupComment;
    }

    try {
      if (historyEntries.length > 0 || Object.keys(updates).length > 1) {
        if (historyEntries.length > 0) {
          updates.history = arrayUnion(...historyEntries);
        }
        await updateDoc(ticketDocRef, updates);

        if(!notificationMessage) {
            notificationMessage = `${user.name} updated ticket ${ticket.id.substring(0,12)}`;
        }
        await createTicketUpdateNotification(ticket.id, updatedTicketData, user, notificationMessage);

        toast({ title: 'Ticket Updated', description: 'Your update has been saved.' });
      }

      actionsForm.reset({ 
          comment: '', 
          updateType: '', 
          assignedToWorkgroupId: updates.assignedToWorkgroupId ?? ticket.assignedToWorkgroupId ?? '', 
          resolutionDate: null,
      });
      fetchTicket();
    } catch (error) {
      console.error('Error updating ticket:', error);
      toast({ title: 'Update Failed', description: 'Could not update ticket. Please try again.', variant: 'destructive' });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const onResolutionSubmit = async (data: ResolutionFeedbackFormValues) => {
    if (!user || !ticket || !canCloseTicket) {
      toast({ title: 'Error', description: 'User or ticket data not available, or permission denied.', variant: 'destructive' });
      return;
    }
    setIsSubmittingResolution(true);
    const ticketDocRef = doc(db, 'tickets', ticketId);

    const resolutionComment = `Ticket closed. Satisfaction: ${data.customerSatisfaction}. Feedback: ${data.closerFeedback || 'N/A'}`;
    const updates:any = {
      status: 'Closed' as TicketStatus,
      customerSatisfaction: data.customerSatisfaction,
      closerFeedback: data.closerFeedback || '',
      closedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      history: arrayUnion({
        id: crypto.randomUUID(),
        userId: user.id,
        userName: user.name,
        comment: resolutionComment,
        createdAt: new Date().toISOString(),
        isInternal: true,
        type: 'status_change' as const,
      }),
    };

    try {
      await updateDoc(ticketDocRef, updates);

      const notificationMessage = `Ticket ${ticket.id.substring(0,12)} was closed by ${user.name}.`;
      await createTicketUpdateNotification(ticket.id, ticket, user, notificationMessage);

      toast({ title: 'Ticket Closed', description: 'Feedback has been saved and the ticket is now closed.' });
      fetchTicket();
    } catch (error) {
      console.error('Error closing ticket:', error);
      toast({ title: 'Update Failed', description: 'Could not close the ticket.', variant: 'destructive' });
    } finally {
      setIsSubmittingResolution(false);
    }
  };

  const getSlaBadgeVariant = (slaStatus: Ticket['slaStatus']): 'default' | 'destructive' | 'secondary' | 'outline' => {
    if (slaStatus === 'Breached') return 'destructive';
    if (slaStatus === 'At Risk') return 'secondary';
    if (slaStatus === 'Met' || slaStatus === 'On Track') return 'default';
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
            Ticket Details: <Badge variant="outline" className="ml-3 text-xl px-3 py-1">{ticket.id}</Badge>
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
                <div><strong className="text-muted-foreground">Assigned Agent:</strong> {ticket.assignedToUserName || 'N/A'}</div>
                <div><strong className="text-muted-foreground">Assigned Workgroup:</strong> {ticket.assignedToWorkgroupId || 'N/A'}</div>
                <div><strong className="text-muted-foreground">SLA Due Date:</strong> {displayDate(ticket.slaDueDate)}</div>
                <div>
                    <strong className="text-muted-foreground">SLA Status:</strong>
                    {ticket.slaStatus ? <Badge variant={getSlaBadgeVariant(ticket.slaStatus)}>{ticket.slaStatus}</Badge> : 'N/A'}
                </div>
                <div><strong className="text-muted-foreground">Service/Product:</strong> {ticket.serviceProduct || 'N/A'}</div>
                <div><strong className="text-muted-foreground">Source:</strong> {ticket.source || 'N/A'}</div>
                {ticket.customerSatisfaction && (
                  <div className="md:col-span-2"><strong className="text-muted-foreground">Customer Satisfaction:</strong> {ticket.customerSatisfaction}</div>
                )}
                 {ticket.closerFeedback && (
                  <div className="md:col-span-2"><strong className="text-muted-foreground">Closer Feedback:</strong> {ticket.closerFeedback}</div>
                )}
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
          
          {canReassign && ticket.status !== 'Resolved' && ticket.status !== 'Closed' && (
              <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="text-xl flex items-center"><User className="mr-2 h-5 w-5 text-primary" /> Assign Agent</CardTitle>
                </CardHeader>
                <form onSubmit={assignmentForm.handleSubmit(onAssignmentSubmit)}>
                    <CardContent>
                        <div>
                            <Label htmlFor="assignedToUserId">Assign to a specific agent</Label>
                            <Controller
                                name="assignedToUserId"
                                control={assignmentForm.control}
                                render={({ field }) => (
                                <Select onValueChange={(value) => field.onChange(value === 'none' ? null : value)} value={field.value || 'none'} disabled={isSubmittingAssignment}>
                                    <SelectTrigger id="assignedToUserId">
                                    <SelectValue placeholder="Select CSC agent..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                    <SelectItem value="none">-- Unassign --</SelectItem>
                                    {assignableUsers.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                )}
                            />
                            <p className="text-xs text-muted-foreground mt-1">Assigning an agent will remove any workgroup assignment.</p>
                        </div>
                    </CardContent>
                    <CardFooter>
                        <Button type="submit" className="w-full" disabled={isSubmittingAssignment}>
                            {isSubmittingAssignment ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Save Agent Assignment
                        </Button>
                    </CardFooter>
                </form>
              </Card>
          )}

          {ticket.status === 'Resolved' ? (
              <Card className="shadow-lg sticky top-20">
                <CardHeader>
                  <CardTitle className="text-xl flex items-center"><Star className="mr-2 h-5 w-5 text-primary"/> Resolution Feedback</CardTitle>
                  <CardDescription>Provide feedback and satisfaction to close the ticket.</CardDescription>
                </CardHeader>
                <form onSubmit={resolutionForm.handleSubmit(onResolutionSubmit)} id="resolutionForm">
                  <CardContent className="space-y-4">
                    <div>
                      <Label htmlFor="customerSatisfaction">Customer Satisfaction</Label>
                      <Controller
                        name="customerSatisfaction"
                        control={resolutionForm.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value} disabled={!canCloseTicket || isSubmittingResolution}>
                            <SelectTrigger id="customerSatisfaction">
                              <SelectValue placeholder="-- Not Specified --" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Satisfied">Satisfied</SelectItem>
                              <SelectItem value="Not Satisfied">Not Satisfied</SelectItem>
                              <SelectItem value="Not Reachable">Not Reachable</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      />
                      {resolutionForm.formState.errors.customerSatisfaction && <p className="text-sm text-destructive mt-1">{resolutionForm.formState.errors.customerSatisfaction.message}</p>}
                    </div>
                    <div>
                      <Label htmlFor="closerFeedback">Closer Feedback</Label>
                      <Textarea
                        id="closerFeedback"
                        {...resolutionForm.register('closerFeedback')}
                        placeholder="Provide feedback on ticket resolution..."
                        rows={4}
                        disabled={!canCloseTicket || isSubmittingResolution}
                      />
                    </div>
                     {!canCloseTicket && (
                        <Alert variant="default" className="mt-4">
                            <ShieldAlert className="h-4 w-4" />
                            <AlertTitle>Permission Denied</AlertTitle>
                            <AlertDescription>
                                Your role does not have permission to close this ticket.
                            </AlertDescription>
                        </Alert>
                    )}
                  </CardContent>
                  <CardFooter>
                    <Button type="submit" className="w-full" disabled={!canCloseTicket || isSubmittingResolution}>
                        {isSubmittingResolution ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        Save Feedback & Close Ticket
                    </Button>
                  </CardFooter>
                </form>
              </Card>
          ) : ticket.status !== 'Closed' ? (
              <Card className="shadow-lg sticky top-20">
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
                       <p className="text-xs text-muted-foreground mt-1">Assigning a workgroup will remove any agent assignment.</p>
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
                      <Label htmlFor="updateType">Update ticket</Label>
                      <Controller
                        name="updateType"
                        control={actionsForm.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value || ''}>
                            <SelectTrigger id="updateType">
                              <SelectValue placeholder="Select an action..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Update">Update</SelectItem>
                              <SelectItem value="Resolve">Resolve</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                    {updateTypeWatcher === 'Resolve' && (
                      <div>
                        <Label htmlFor="resolutionDate">Resolution Date</Label>
                        <Controller
                          name="resolutionDate"
                          control={actionsForm.control}
                          render={({ field }) => (
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button
                                  variant={"outline"}
                                  className={cn(
                                    "w-full justify-start text-left font-normal",
                                    !field.value && "text-muted-foreground"
                                  )}
                                >
                                  <CalendarIcon className="mr-2 h-4 w-4" />
                                  {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-0">
                                <Calendar
                                  mode="single"
                                  selected={field.value ?? undefined}
                                  onSelect={field.onChange}
                                  initialFocus
                                />
                              </PopoverContent>
                            </Popover>
                          )}
                        />
                      </div>
                    )}
                    <Button type="submit" className="w-full" disabled={isSubmittingAction}>
                      {isSubmittingAction ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                      Submit Update
                    </Button>
                  </form>
                </CardContent>
              </Card>
          ) : (
            <Card className="shadow-lg sticky top-20">
                <CardHeader>
                    <CardTitle className="text-xl flex items-center"><CheckCircle2 className="mr-2 h-5 w-5 text-green-600"/> Ticket Closed</CardTitle>
                    <CardDescription>This ticket has been closed and is now read-only.</CardDescription>
                </CardHeader>
            </Card>
          )}
          
          <Card className="shadow-lg">
            <CardHeader><CardTitle className="text-xl flex items-center"><MessageSquare className="mr-2 h-5 w-5 text-primary"/> Ticket History</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[300px] pr-4">
                {ticket.history && ticket.history.length > 0 ? (
                  <div className="space-y-4">
                    {ticket.history.slice().reverse().map((entry, index) => (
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
                    disabled={isSubmittingAttachment || ticket.status === 'Resolved' || ticket.status === 'Closed'}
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
                 <Button type="submit" className="w-full" disabled={isSubmittingAttachment || attachedFilesClient.length === 0 || ticket.status === 'Resolved' || ticket.status === 'Closed'}>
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
