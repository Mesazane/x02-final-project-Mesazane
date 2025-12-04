import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface Participant {
  id: string;
  username: string;
  name: string;
  profilePicture: string | null;
}

interface Message {
  id: string;
  content: string;
  senderId: string;
  sender: Participant;
  read: boolean;
  createdAt: string;
}

interface ConversationData {
  id: string;
  participants: Participant[];
}

export default function ConversationPage() {
  const { user, accessToken: token } = useAuth();
  const router = useRouter();
  const { conversationId } = router.query;
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversation, setConversation] = useState<ConversationData | null>(null);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!token) {
      router.push('/login');
      return;
    }
    if (conversationId) {
      fetchMessages();
      // Poll for new messages every 3 seconds
      const interval = setInterval(fetchMessages, 3000);
      return () => clearInterval(interval);
    }
  }, [token, conversationId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchMessages = async () => {
    try {
      const res = await fetch(`${API_URL}/messages/${conversationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages);
        setConversation(data.conversation);
        
        // Mark unread messages as read
        const unreadMessages = data.messages.filter(
          (m: Message) => !m.read && m.senderId !== user?.username
        );
        for (const msg of unreadMessages) {
          await fetch(`${API_URL}/messages/${msg.id}/read`, {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${token}` },
          });
        }
      }
    } catch (err) {
      console.error('Error fetching messages:', err);
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || sending) return;

    const otherUser = getOtherParticipant();
    if (!otherUser) return;

    setSending(true);
    try {
      const res = await fetch(`${API_URL}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipientUsername: otherUser.username,
          content: newMessage.trim(),
        }),
      });

      if (res.ok) {
        setNewMessage('');
        await fetchMessages();
      }
    } catch (err) {
      console.error('Error sending message:', err);
    } finally {
      setSending(false);
    }
  };

  const getOtherParticipant = (): Participant | null => {
    return conversation?.participants.find(p => p.username !== user?.username) || null;
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDateDivider = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      return 'Today';
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString([], { 
        weekday: 'long', 
        month: 'short', 
        day: 'numeric' 
      });
    }
  };

  const shouldShowDateDivider = (currentMsg: Message, previousMsg: Message | null) => {
    if (!previousMsg) return true;
    const currentDate = new Date(currentMsg.createdAt).toDateString();
    const previousDate = new Date(previousMsg.createdAt).toDateString();
    return currentDate !== previousDate;
  };

  const otherUser = getOtherParticipant();

  if (loading) {
    return (
      <Layout>
        <div className="d-flex justify-content-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="d-flex flex-column" style={{ height: 'calc(100vh - 56px)' }}>
        {/* Header */}
        <div className="bg-white border-bottom p-3 d-flex align-items-center">
          <Link href="/messages" className="btn btn-link text-dark p-0 me-3">
            <i className="bi bi-arrow-left fs-5"></i>
          </Link>
          {otherUser && (
            <Link 
              href={`/profile/${otherUser.username}`}
              className="d-flex align-items-center text-decoration-none text-dark"
            >
              {otherUser.profilePicture ? (
                <img
                  src={`${API_URL}${otherUser.profilePicture}`}
                  alt={otherUser.name}
                  className="rounded-circle me-2"
                  style={{ width: '40px', height: '40px', objectFit: 'cover' }}
                />
              ) : (
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center text-white me-2"
                  style={{
                    width: '40px',
                    height: '40px',
                    backgroundColor: `hsl(${otherUser.username.charCodeAt(0) * 10}, 70%, 50%)`,
                    fontWeight: 'bold',
                  }}
                >
                  {otherUser.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <strong>{otherUser.name}</strong>
                <div className="text-muted small">@{otherUser.username}</div>
              </div>
            </Link>
          )}
        </div>

        {/* Messages */}
        <div 
          className="flex-grow-1 overflow-auto p-3"
          style={{ backgroundColor: '#f8f9fa' }}
        >
          <div className="container" style={{ maxWidth: '600px' }}>
            {messages.length === 0 ? (
              <div className="text-center py-5 text-muted">
                <i className="bi bi-chat-dots" style={{ fontSize: '3rem' }}></i>
                <p className="mt-3">No messages yet</p>
                <p className="small">Say hello! 👋</p>
              </div>
            ) : (
              messages.map((message, index) => {
                const isOwnMessage = message.senderId === user?.username;
                const previousMsg = index > 0 ? messages[index - 1] : null;
                const showDateDivider = shouldShowDateDivider(message, previousMsg);

                return (
                  <div key={message.id}>
                    {showDateDivider && (
                      <div className="text-center my-3">
                        <span className="badge bg-secondary bg-opacity-25 text-dark">
                          {formatDateDivider(message.createdAt)}
                        </span>
                      </div>
                    )}
                    <div
                      className={`d-flex mb-2 ${isOwnMessage ? 'justify-content-end' : 'justify-content-start'}`}
                    >
                      <div
                        className={`p-2 px-3 rounded-3 ${
                          isOwnMessage
                            ? 'bg-primary text-white'
                            : 'bg-white border'
                        }`}
                        style={{ maxWidth: '75%' }}
                      >
                        <p className="mb-1" style={{ whiteSpace: 'pre-wrap' }}>
                          {message.content}
                        </p>
                        <div 
                          className={`d-flex align-items-center justify-content-end gap-1 ${
                            isOwnMessage ? 'text-white-50' : 'text-muted'
                          }`}
                          style={{ fontSize: '0.75rem' }}
                        >
                          <span>{formatTime(message.createdAt)}</span>
                          {isOwnMessage && (
                            <i className={`bi ${message.read ? 'bi-check2-all' : 'bi-check2'}`}></i>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Message Input */}
        <div className="bg-white border-top p-3">
          <div className="container" style={{ maxWidth: '600px' }}>
            <form onSubmit={sendMessage} className="d-flex gap-2">
              <input
                type="text"
                className="form-control rounded-pill"
                placeholder="Type a message..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                disabled={sending}
              />
              <button
                type="submit"
                className="btn btn-primary rounded-circle d-flex align-items-center justify-content-center"
                style={{ width: '42px', height: '42px' }}
                disabled={!newMessage.trim() || sending}
              >
                {sending ? (
                  <span className="spinner-border spinner-border-sm" role="status">
                    <span className="visually-hidden">Sending...</span>
                  </span>
                ) : (
                  <i className="bi bi-send-fill"></i>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </Layout>
  );
}
