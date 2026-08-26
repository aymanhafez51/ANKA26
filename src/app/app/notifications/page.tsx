
'use client';

import React, { useMemo } from 'react';
import { useNotifications } from '@/contexts/NotificationContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Bell, CheckCheck, Mail } from 'lucide-react';
import Link from 'next/link';
import { formatDistanceToNow, subDays, isAfter } from 'date-fns';
import { cn } from '@/lib/utils';

export default function NotificationsPage() {
  const { notifications, unreadCount, markAllAsRead, markAsRead } = useNotifications();

  const sevenDaysAgo = subDays(new Date(), 7);

  const filteredNotifications = useMemo(() => {
    return notifications.filter(notification => 
      isAfter(new Date(notification.createdAt), sevenDaysAgo)
    );
  }, [notifications, sevenDaysAgo]);

  return (
    <div className="space-y-6 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline">Notifications</h1>
          <p className="text-muted-foreground">View your notifications from the last 7 days.</p>
        </div>
        {unreadCount > 0 && (
          <Button onClick={markAllAsRead}>
            <CheckCheck className="mr-2 h-4 w-4" />
            Mark all as read ({unreadCount})
          </Button>
        )}
      </div>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>
            You have {filteredNotifications.length} notifications in the last 7 days. {unreadCount > 0 ? `${unreadCount} are unread in total.` : 'All caught up!'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-60 border-2 border-dashed rounded-md">
              <Bell className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-lg">No notifications in the last 7 days.</p>
              <p className="text-muted-foreground text-sm">Older updates and alerts won't appear here.</p>
            </div>
          ) : (
            <ScrollArea className="h-[calc(100vh-22rem)]">
              <div className="space-y-4 pr-4">
                {filteredNotifications.map((notification) => (
                  <Link
                    key={notification.id}
                    href={notification.link || '#'}
                    onClick={() => !notification.isRead && markAsRead(notification.id)}
                    className={cn(
                      "block p-4 rounded-lg border transition-colors",
                      !notification.isRead ? "bg-secondary/50 border-primary/20 hover:bg-secondary" : "bg-transparent hover:bg-muted/50"
                    )}
                  >
                    <div className="flex items-start justify-between">
                       <div className="flex items-start gap-4">
                        <div className="w-8 flex-shrink-0 pt-1">
                            <div className={cn(
                                "h-8 w-8 rounded-full flex items-center justify-center",
                                !notification.isRead ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                            )}>
                                <Mail className="h-4 w-4"/>
                            </div>
                        </div>
                        <div className="flex-1">
                            <p className="font-semibold">{notification.title}</p>
                            <p className="text-sm text-muted-foreground">{notification.description}</p>
                            <p className="text-xs text-muted-foreground/80 mt-1">
                                {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                            </p>
                        </div>
                       </div>
                      {!notification.isRead && (
                        <div className="w-2.5 h-2.5 bg-primary rounded-full shrink-0 mt-1.5" title="Unread"></div>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
