import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';
import Head from 'next/head';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface Notification {
  id: string;
  type: string;
  read: boolean;
  message: string | null;
  postId: string | null;
  createdAt: string;
  sender: {
    username: string;
    displayName: string | null;
    profilePicture: string | null;
  } | null;
}

export default function NotificationsPage() {
  const { accessToken } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/notifications`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch notifications');

      const data = await response.json();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markAsRead = async (notificationId: string) => {
    try {
      await fetch(`${API_URL}/notifications/${notificationId}/read`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      setNotifications(
        notifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error(err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await fetch(`${API_URL}/notifications/read-all`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      setNotifications(notifications.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'like':
        return '❤️';
      case 'repost':
        return '🔄';
      case 'comment':
        return '💬';
      case 'reply':
        return '↩️';
      case 'follow':
        return '👤';
      case 'mention':
        return '📢';
      default:
        return '🔔';
    }
  };

  const getNotificationText = (notification: Notification) => {
    const senderName = notification.sender?.displayName || notification.sender?.username || 'Someone';
    switch (notification.type) {
      case 'like':
        return `${senderName} liked your post`;
      case 'repost':
        return `${senderName} reposted your post`;
      case 'comment':
        return `${senderName} commented on your post`;
      case 'reply':
        return `${senderName} replied to your post`;
      case 'follow':
        return `${senderName} started following you`;
      case 'mention':
        return `${senderName} mentioned you in a post`;
      default:
        return notification.message || 'New notification';
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <ProtectedRoute>
      <Head>
        <title>Notifications - Final Project</title>
      </Head>
      <Layout>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h1>
            Notifications
            {unreadCount > 0 && (
              <span className="badge bg-danger ms-2">{unreadCount}</span>
            )}
          </h1>
          {unreadCount > 0 && (
            <button className="btn btn-outline-primary" onClick={markAllAsRead}>
              Mark all as read
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        ) : notifications.length === 0 ? (
          <div className="alert alert-info">No notifications yet.</div>
        ) : (
          <div className="list-group">
            {notifications.map((notification) => (
              <div
                key={notification.id}
                className={`list-group-item list-group-item-action ${
                  !notification.read ? 'bg-light' : ''
                }`}
                onClick={() => !notification.read && markAsRead(notification.id)}
                style={{ cursor: notification.read ? 'default' : 'pointer' }}
              >
                <div className="d-flex align-items-start gap-3">
                  <span className="fs-4">{getNotificationIcon(notification.type)}</span>
                  <div className="flex-grow-1">
                    <div className="d-flex justify-content-between">
                      <div>
                        <strong>{getNotificationText(notification)}</strong>
                        {notification.message && notification.type !== 'follow' && (
                          <p className="text-muted small mb-0 mt-1">
                            &quot;{notification.message.substring(0, 100)}
                            {notification.message.length > 100 ? '...' : ''}&quot;
                          </p>
                        )}
                      </div>
                      <small className="text-muted">
                        {formatDate(notification.createdAt)}
                      </small>
                    </div>
                    <div className="mt-2">
                      {notification.type === 'follow' && notification.sender ? (
                        <Link
                          href={`/profile/${notification.sender.username}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          View Profile
                        </Link>
                      ) : notification.postId ? (
                        <Link
                          href={`/posts/${notification.postId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          View Post
                        </Link>
                      ) : null}
                    </div>
                  </div>
                  {!notification.read && (
                    <span className="badge bg-primary rounded-pill">New</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Layout>
    </ProtectedRoute>
  );
}
