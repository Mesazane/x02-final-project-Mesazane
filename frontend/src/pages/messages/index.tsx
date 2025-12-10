import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

// Common emojis for reactions
const EMOJI_OPTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍', '👎', '🎉'];

interface OtherUser {
  username: string;
  displayName: string | null;
  profilePicture: string | null;
}

interface SearchUser {
  username: string;
  displayName: string | null;
  profilePicture: string | null;
}

interface LastMessage {
  content: string;
  createdAt: string;
  senderId: string;
}

interface Conversation {
  id: string;
  otherUser: OtherUser;
  lastMessage: LastMessage | null;
  unreadCount: number;
  updatedAt: string;
}

interface Sender {
  username: string;
  displayName: string | null;
  profilePicture: string | null;
}

interface MessageReaction {
  id: string;
  emoji: string;
  userId: string;
  user: {
    username: string;
    displayName: string | null;
  };
}

interface ReplyTo {
  id: string;
  content: string;
  senderId: string;
  sender: {
    username: string;
    displayName: string | null;
  };
  isDeleted?: boolean;
}

interface Message {
  id: string;
  content: string;
  senderId: string;
  sender: Sender;
  read: boolean;
  readAt?: string | null;
  createdAt: string;
  attachmentPath?: string | null;
  attachmentName?: string | null;
  attachmentType?: string | null;
  isEdited?: boolean;
  editedAt?: string | null;
  isDeleted?: boolean;
  reactions?: MessageReaction[];
  replyTo?: ReplyTo | null;
}

interface MessageInfo {
  id: string;
  content: string;
  senderId: string;
  sender: Sender;
  createdAt: string;
  read: boolean;
  readAt: string | null;
  isEdited: boolean;
  editedAt: string | null;
  isDeleted: boolean;
  reactions: MessageReaction[];
}

export default function MessagesPage() {
  const { user, accessToken: token } = useAuth();
  const router = useRouter();
  
  // Conversations list state
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  
  // New message form state
  const [showNewMessage, setShowNewMessage] = useState(false);
  const [newMessageUsername, setNewMessageUsername] = useState('');
  const [error, setError] = useState('');
  
  // User search autocomplete state
  const [userSearchResults, setUserSearchResults] = useState<SearchUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  // Selected conversation / chat state
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [selectedOtherUser, setSelectedOtherUser] = useState<OtherUser | null>(null);
  
  // Message input state
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Message action states
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [messageInfo, setMessageInfo] = useState<MessageInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);

  useEffect(() => {
    if (!token) {
      router.push('/auth/login');
      return;
    }
    fetchConversations();
    const interval = setInterval(fetchConversations, 10000);
    return () => clearInterval(interval);
  }, [token]);

  // Handle URL query parameter for pre-selecting conversation
  useEffect(() => {
    const targetUser = router.query.user as string;
    const conversationParam = router.query.conversation as string;
    
    if (targetUser && token) {
      setNewMessageUsername(targetUser);
      setShowNewMessage(true);
    }
    
    // Handle conversation redirect from [conversationId].tsx
    if (conversationParam && token) {
      setSelectedConversationId(conversationParam);
      setLoadingMessages(true);
    }
  }, [router.query.user, router.query.conversation, token]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close message actions dropdown and emoji picker when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      // Check if click is outside message actions
      if (!target.closest('.message-actions') && !target.closest('.position-relative')) {
        setActiveDropdown(null);
        setShowEmojiPicker(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch messages when conversation is selected
  useEffect(() => {
    if (selectedConversationId && token) {
      fetchMessages(selectedConversationId);
      const interval = setInterval(() => fetchMessages(selectedConversationId), 3000);
      return () => clearInterval(interval);
    }
  }, [selectedConversationId, token]);

  // Scroll to bottom only when sending a new message or first load
  const prevMessagesLengthRef = useRef(0);
  
  useEffect(() => {
    // Only scroll if messages were added (not on initial load or polling updates)
    if (messages.length > prevMessagesLengthRef.current && prevMessagesLengthRef.current > 0) {
      scrollToBottom();
    } else if (prevMessagesLengthRef.current === 0 && messages.length > 0) {
      // Initial load - scroll to bottom
      scrollToBottom();
    }
    prevMessagesLengthRef.current = messages.length;
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchConversations = async () => {
    try {
      const res = await fetch(`${API_URL}/messages/conversations`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations || []);
      }
    } catch (err) {
      console.error('Error fetching conversations:', err);
    } finally {
      setLoadingConversations(false);
    }
  };

  const fetchMessages = async (conversationId: string) => {
    try {
      const res = await fetch(`${API_URL}/messages/conversations/${conversationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
        setSelectedOtherUser(data.conversation?.otherUser || null);
      }
    } catch (err) {
      console.error('Error fetching messages:', err);
    } finally {
      setLoadingMessages(false);
    }
  };

  const searchUsers = async (query: string) => {
    if (!query.trim() || query.length < 1) {
      setUserSearchResults([]);
      setShowDropdown(false);
      return;
    }

    setIsSearching(true);
    try {
      const res = await fetch(`${API_URL}/users/search?q=${encodeURIComponent(query)}&limit=5`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const filtered = (data.users || data || []).filter(
          (u: SearchUser) => u.username !== user?.username
        );
        setUserSearchResults(filtered);
        setShowDropdown(filtered.length > 0);
      }
    } catch (err) {
      console.error('Error searching users:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleUsernameChange = (value: string) => {
    setNewMessageUsername(value);
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      searchUsers(value);
    }, 300);
  };

  const selectUser = (selectedUser: SearchUser) => {
    setNewMessageUsername(selectedUser.username);
    setShowDropdown(false);
    setUserSearchResults([]);
  };

  const startNewConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!newMessageUsername.trim()) return;

    try {
      const res = await fetch(`${API_URL}/messages/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipientUsername: newMessageUsername.trim(),
          content: '👋',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setShowNewMessage(false);
        setNewMessageUsername('');
        setSelectedConversationId(data.conversationId);
        await fetchConversations();
      } else {
        const errorData = await res.json();
        setError(errorData.message || 'User not found');
      }
    } catch (err) {
      setError('Failed to start conversation');
    }
  };

  const selectConversation = (conversation: Conversation) => {
    setSelectedConversationId(conversation.id);
    setSelectedOtherUser(conversation.otherUser);
    setLoadingMessages(true);
    setShowNewMessage(false);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !attachment) || sending || !selectedConversationId) return;

    setSending(true);
    try {
      const formData = new FormData();
      formData.append('content', newMessage.trim());
      if (attachment) {
        formData.append('attachment', attachment);
      }

      const res = await fetch(`${API_URL}/messages/conversations/${selectedConversationId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (res.ok) {
        setNewMessage('');
        setAttachment(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        await fetchMessages(selectedConversationId);
        await fetchConversations();
      }
    } catch (err) {
      console.error('Error sending message:', err);
    } finally {
      setSending(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAttachment(file);
    }
  };

  const removeAttachment = () => {
    setAttachment(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Message action handlers
  const handleEditMessage = async (messageId: string) => {
    if (!editContent.trim()) return;
    
    try {
      const res = await fetch(`${API_URL}/messages/${messageId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: editContent.trim() }),
      });

      if (res.ok) {
        setEditingMessage(null);
        setEditContent('');
        await fetchMessages(selectedConversationId!);
      }
    } catch (err) {
      console.error('Error editing message:', err);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!confirm('Are you sure you want to delete this message?')) return;
    
    try {
      const res = await fetch(`${API_URL}/messages/${messageId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        await fetchMessages(selectedConversationId!);
        await fetchConversations();
      }
    } catch (err) {
      console.error('Error deleting message:', err);
    }
    setActiveDropdown(null);
  };

  const handleDeleteAttachment = async (messageId: string) => {
    if (!confirm('Are you sure you want to delete this attachment?')) return;
    
    try {
      const res = await fetch(`${API_URL}/messages/${messageId}/attachment`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        await fetchMessages(selectedConversationId!);
      }
    } catch (err) {
      console.error('Error deleting attachment:', err);
    }
    setActiveDropdown(null);
  };

  const handleCopyMessage = (content: string) => {
    navigator.clipboard.writeText(content);
    setActiveDropdown(null);
  };

  const handleReplyMessage = (message: Message) => {
    setReplyingTo(message);
    setActiveDropdown(null);
  };

  const handleShowInfo = async (messageId: string) => {
    setLoadingInfo(true);
    setShowInfoModal(true);
    setActiveDropdown(null);
    
    try {
      const res = await fetch(`${API_URL}/messages/${messageId}/info`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const data = await res.json();
        setMessageInfo(data);
      }
    } catch (err) {
      console.error('Error fetching message info:', err);
    } finally {
      setLoadingInfo(false);
    }
  };

  const handleAddReaction = async (messageId: string, emoji: string) => {
    try {
      const res = await fetch(`${API_URL}/messages/${messageId}/reactions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ emoji }),
      });

      if (res.ok) {
        await fetchMessages(selectedConversationId!);
      }
    } catch (err) {
      console.error('Error adding reaction:', err);
    }
    setShowEmojiPicker(null);
  };

  const handleRemoveReaction = async (messageId: string, emoji: string) => {
    try {
      const res = await fetch(`${API_URL}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        await fetchMessages(selectedConversationId!);
      }
    } catch (err) {
      console.error('Error removing reaction:', err);
    }
  };

  const sendReplyMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !attachment) || sending || !selectedConversationId || !replyingTo) return;

    setSending(true);
    try {
      const formData = new FormData();
      formData.append('content', newMessage.trim());
      formData.append('replyToId', replyingTo.id);
      if (attachment) {
        formData.append('attachment', attachment);
      }

      const res = await fetch(`${API_URL}/messages/conversations/${selectedConversationId}/reply`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (res.ok) {
        setNewMessage('');
        setAttachment(null);
        setReplyingTo(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        await fetchMessages(selectedConversationId);
        await fetchConversations();
      }
    } catch (err) {
      console.error('Error sending reply:', err);
    } finally {
      setSending(false);
    }
  };

  const formatFullDate = (dateString: string | null) => {
    if (!dateString) return 'Never';
    return new Date(dateString).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  const formatDateDivider = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return date.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  };

  const shouldShowDateDivider = (currentMsg: Message, previousMsg: Message | null) => {
    if (!previousMsg) return true;
    const currentDate = new Date(currentMsg.createdAt).toDateString();
    const previousDate = new Date(previousMsg.createdAt).toDateString();
    return currentDate !== previousDate;
  };

  const isImageAttachment = (mimeType: string | null | undefined) => {
    return mimeType?.startsWith('image/');
  };

  const renderAttachment = (message: Message, isOwnMessage: boolean) => {
    if (!message.attachmentPath) return null;

    if (isImageAttachment(message.attachmentType)) {
      return (
        <a 
          href={`${API_URL}/uploads/${message.attachmentPath}`} 
          target="_blank" 
          rel="noopener noreferrer"
          className="d-block mb-1"
        >
          <img
            src={`${API_URL}/uploads/${message.attachmentPath}`}
            alt={message.attachmentName || 'attachment'}
            style={{ maxWidth: '200px', maxHeight: '200px', borderRadius: '8px' }}
          />
        </a>
      );
    }

    return (
      <a
        href={`${API_URL}/uploads/${message.attachmentPath}`}
        target="_blank"
        rel="noopener noreferrer"
        className={`d-flex align-items-center gap-2 p-2 rounded mb-1 text-decoration-none ${
          isOwnMessage ? 'bg-primary-subtle text-primary' : 'bg-light text-dark'
        }`}
        download={message.attachmentName}
      >
        <i className="bi bi-file-earmark fs-4"></i>
        <div className="overflow-hidden">
          <div className="text-truncate small fw-medium" style={{ maxWidth: '150px' }}>
            {message.attachmentName}
          </div>
          <div className="text-muted" style={{ fontSize: '0.7rem' }}>
            Click to download
          </div>
        </div>
      </a>
    );
  };

  if (loadingConversations) {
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
      <div className="d-flex" style={{ height: 'calc(100vh - 200px)' }}>
        {/* Left Panel - Conversations List */}
        <div 
          className="bg-white border-end d-flex flex-column"
          style={{ width: '350px', minWidth: '350px' }}
        >
          {/* Header */}
          <div className="p-3 border-bottom d-flex justify-content-between align-items-center">
            <h5 className="mb-0">Messages</h5>
            <button
              className="btn btn-sm btn-primary rounded-pill"
              onClick={() => setShowNewMessage(!showNewMessage)}
            >
              <i className="bi bi-plus-lg me-1"></i>
              New
            </button>
          </div>

          {/* New Message Form */}
          {showNewMessage && (
            <div className="p-3 border-bottom bg-light">
              <form onSubmit={startNewConversation}>
                <label className="form-label small fw-medium">Send message to:</label>
                <div className="position-relative" ref={dropdownRef}>
                  <div className="input-group input-group-sm">
                    <span className="input-group-text">@</span>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Search for a user..."
                      value={newMessageUsername}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      onFocus={() => {
                        if (userSearchResults.length > 0) setShowDropdown(true);
                      }}
                      autoComplete="off"
                    />
                    {isSearching && (
                      <span className="input-group-text">
                        <span className="spinner-border spinner-border-sm" role="status"></span>
                      </span>
                    )}
                  </div>
                  
                  {showDropdown && userSearchResults.length > 0 && (
                    <div 
                      className="position-absolute w-100 bg-white border rounded shadow-sm mt-1" 
                      style={{ zIndex: 1000, maxHeight: '200px', overflowY: 'auto' }}
                    >
                      {userSearchResults.map((searchUser) => (
                        <button
                          key={searchUser.username}
                          type="button"
                          className="btn btn-light w-100 text-start d-flex align-items-center p-2 border-0 border-bottom"
                          onClick={() => selectUser(searchUser)}
                          style={{ borderRadius: 0 }}
                        >
                          {searchUser.profilePicture ? (
                            <img
                              src={`${API_URL}/uploads/${searchUser.profilePicture}`}
                              alt={searchUser.username}
                              className="rounded-circle me-2"
                              style={{ width: '32px', height: '32px', objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              className="rounded-circle d-flex align-items-center justify-content-center text-white me-2"
                              style={{
                                width: '32px',
                                height: '32px',
                                backgroundColor: `hsl(${searchUser.username.charCodeAt(0) * 10}, 70%, 50%)`,
                                fontSize: '0.8rem',
                                fontWeight: 'bold',
                              }}
                            >
                              {(searchUser.displayName || searchUser.username).charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="fw-semibold small">{searchUser.displayName || searchUser.username}</div>
                            <small className="text-muted">@{searchUser.username}</small>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {error && <div className="alert alert-danger py-1 mt-2 small">{error}</div>}
                <div className="d-flex gap-2 mt-2">
                  <button type="submit" className="btn btn-sm btn-primary">Start</button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => {
                      setShowNewMessage(false);
                      setNewMessageUsername('');
                      setError('');
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Conversations List */}
          <div className="flex-grow-1 overflow-auto">
            {conversations.length === 0 ? (
              <div className="text-center py-5 text-muted">
                <i className="bi bi-chat-dots" style={{ fontSize: '2rem' }}></i>
                <p className="mt-2 small">No messages yet</p>
              </div>
            ) : (
              conversations.map((conversation) => {
                const otherUser = conversation.otherUser;
                if (!otherUser) return null;
                const displayName = otherUser.displayName || otherUser.username;
                const isSelected = selectedConversationId === conversation.id;

                return (
                  <button
                    key={conversation.id}
                    className={`btn btn-light w-100 text-start d-flex align-items-center p-3 border-0 border-bottom ${
                      isSelected ? 'bg-primary bg-opacity-10' : ''
                    } ${conversation.unreadCount > 0 ? 'bg-light' : ''}`}
                    style={{ borderRadius: 0 }}
                    onClick={() => selectConversation(conversation)}
                  >
                    {/* Profile Picture */}
                    {otherUser.profilePicture ? (
                      <img
                        src={`${API_URL}/uploads/${otherUser.profilePicture}`}
                        alt={displayName}
                        className="rounded-circle me-3"
                        style={{ width: '48px', height: '48px', objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        className="rounded-circle d-flex align-items-center justify-content-center text-white me-3"
                        style={{
                          width: '48px',
                          height: '48px',
                          backgroundColor: `hsl(${otherUser.username.charCodeAt(0) * 10}, 70%, 50%)`,
                          fontSize: '1.1rem',
                          fontWeight: 'bold',
                        }}
                      >
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                    )}

                    {/* Info */}
                    <div className="flex-grow-1 overflow-hidden">
                      <div className="d-flex justify-content-between align-items-center">
                        <strong className={`${conversation.unreadCount > 0 ? 'fw-bold' : ''}`}>
                          {displayName}
                        </strong>
                        {conversation.lastMessage && (
                          <small className="text-muted">
                            {formatTime(conversation.lastMessage.createdAt)}
                          </small>
                        )}
                      </div>
                      <div className="d-flex align-items-center">
                        <p
                          className={`mb-0 text-truncate small ${
                            conversation.unreadCount > 0 ? 'fw-semibold text-dark' : 'text-muted'
                          }`}
                          style={{ maxWidth: '200px' }}
                        >
                          {conversation.lastMessage?.senderId === user?.username && (
                            <span className="text-muted">You: </span>
                          )}
                          {conversation.lastMessage?.content || 'No messages yet'}
                        </p>
                        {conversation.unreadCount > 0 && (
                          <span className="badge bg-primary rounded-pill ms-auto">
                            {conversation.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Panel - Chat */}
        <div className="flex-grow-1 d-flex flex-column bg-light">
          {selectedConversationId && selectedOtherUser ? (
            <>
              {/* Chat Header */}
              <div className="bg-white border-bottom p-3 d-flex align-items-center">
                <Link 
                  href={`/profile/${selectedOtherUser.username}`}
                  className="d-flex align-items-center text-decoration-none text-dark"
                >
                  {selectedOtherUser.profilePicture ? (
                    <img
                      src={`${API_URL}/uploads/${selectedOtherUser.profilePicture}`}
                      alt={selectedOtherUser.displayName || selectedOtherUser.username}
                      className="rounded-circle me-3"
                      style={{ width: '40px', height: '40px', objectFit: 'cover' }}
                    />
                  ) : (
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center text-white me-3"
                      style={{
                        width: '40px',
                        height: '40px',
                        backgroundColor: `hsl(${selectedOtherUser.username.charCodeAt(0) * 10}, 70%, 50%)`,
                        fontWeight: 'bold',
                      }}
                    >
                      {(selectedOtherUser.displayName || selectedOtherUser.username).charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="fw-bold">{selectedOtherUser.displayName || selectedOtherUser.username}</div>
                    <div className="text-muted small">@{selectedOtherUser.username}</div>
                  </div>
                </Link>
              </div>

              {/* Messages */}
              <div className="flex-grow-1 overflow-auto p-3">
                {loadingMessages ? (
                  <div className="d-flex justify-content-center py-5">
                    <div className="spinner-border text-primary" role="status">
                      <span className="visually-hidden">Loading...</span>
                    </div>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-5 text-muted">
                    <i className="bi bi-chat-dots" style={{ fontSize: '2rem' }}></i>
                    <p className="mt-2">No messages yet. Say hello! 👋</p>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const isOwnMessage = message.senderId === user?.username;
                    const previousMsg = index > 0 ? messages[index - 1] : null;
                    const showDateDivider = shouldShowDateDivider(message, previousMsg);

                    // Group reactions by emoji
                    const groupedReactions = (message.reactions || []).reduce((acc, reaction) => {
                      if (!acc[reaction.emoji]) {
                        acc[reaction.emoji] = [];
                      }
                      acc[reaction.emoji].push(reaction);
                      return acc;
                    }, {} as Record<string, MessageReaction[]>);

                    return (
                      <div key={message.id}>
                        {showDateDivider && (
                          <div className="text-center my-3">
                            <span className="badge bg-secondary bg-opacity-25 text-dark">
                              {formatDateDivider(message.createdAt)}
                            </span>
                          </div>
                        )}
                        
                        {/* Reply preview if this is a reply */}
                        {message.replyTo && !message.replyTo.isDeleted && (
                          <div className={`d-flex mb-1 ${isOwnMessage ? 'justify-content-end' : 'justify-content-start'}`}>
                            <div 
                              className="small text-muted px-2 py-1 rounded bg-opacity-50"
                              style={{ 
                                maxWidth: '60%',
                                borderLeft: '2px solid #6c757d',
                                backgroundColor: 'rgba(108, 117, 125, 0.1)'
                              }}
                            >
                              <div className="fw-semibold" style={{ fontSize: '0.7rem' }}>
                                ↩ Replying to {message.replyTo.sender.displayName || message.replyTo.sender.username}
                              </div>
                              <div className="text-truncate" style={{ fontSize: '0.75rem' }}>
                                {message.replyTo.content || '📎 Attachment'}
                              </div>
                            </div>
                          </div>
                        )}

                        <div
                          className={`d-flex mb-2 ${isOwnMessage ? 'justify-content-end' : 'justify-content-start'} message-container`}
                          style={{ position: 'relative' }}
                          onMouseEnter={(e) => {
                            const actionsEl = e.currentTarget.querySelector('.message-actions') as HTMLElement;
                            if (actionsEl) actionsEl.style.opacity = '1';
                          }}
                          onMouseLeave={(e) => {
                            if (!activeDropdown && !showEmojiPicker) {
                              const actionsEl = e.currentTarget.querySelector('.message-actions') as HTMLElement;
                              if (actionsEl) actionsEl.style.opacity = '0';
                            }
                          }}
                        >
                          {/* Message bubble container with hover actions */}
                          <div 
                            className="d-flex align-items-start gap-1"
                            style={{ maxWidth: '75%' }}
                          >
                            {/* Actions dropdown - shown before message for own messages */}
                            {isOwnMessage && (
                              <div 
                                className="message-actions d-flex align-items-center gap-1" 
                                style={{ 
                                  opacity: activeDropdown === message.id || showEmojiPicker === message.id ? 1 : 0, 
                                  transition: 'opacity 0.2s' 
                                }}
                              >
                                {/* Emoji reaction button */}
                                <div className="position-relative">
                                  <button
                                    className="btn btn-sm btn-light rounded-circle p-1"
                                    style={{ width: '28px', height: '28px', fontSize: '0.8rem' }}
                                    onClick={() => setShowEmojiPicker(showEmojiPicker === message.id ? null : message.id)}
                                    title="React"
                                  >
                                    😊
                                  </button>
                                  {showEmojiPicker === message.id && (
                                    <div 
                                      className="position-absolute bg-white border rounded shadow-sm p-1 d-flex gap-1 flex-wrap"
                                      style={{ 
                                        bottom: '100%', 
                                        right: 0, 
                                        marginBottom: '4px', 
                                        width: '180px',
                                        zIndex: 1000 
                                      }}
                                    >
                                      {EMOJI_OPTIONS.map(emoji => (
                                        <button
                                          key={emoji}
                                          className="btn btn-sm btn-light p-1"
                                          style={{ fontSize: '1rem' }}
                                          onClick={() => handleAddReaction(message.id, emoji)}
                                        >
                                          {emoji}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                                {/* 3-dot menu */}
                                <div className="position-relative">
                                  <button
                                    className="btn btn-sm btn-light rounded-circle p-1 d-flex align-items-center justify-content-center"
                                    style={{ width: '28px', height: '28px', fontSize: '1rem', lineHeight: 1 }}
                                    onClick={() => setActiveDropdown(activeDropdown === message.id ? null : message.id)}
                                    title="More options"
                                  >
                                    ⋯
                                  </button>
                                  {activeDropdown === message.id && !message.isDeleted && (
                                    <div 
                                      className="position-absolute bg-white border rounded shadow-sm py-1"
                                      style={{ 
                                        bottom: '100%', 
                                        right: 0, 
                                        marginBottom: '4px',
                                        minWidth: '120px',
                                        zIndex: 1000 
                                      }}
                                    >
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2"
                                        onClick={() => {
                                          setEditingMessage(message.id);
                                          setEditContent(message.content);
                                          setActiveDropdown(null);
                                        }}
                                      >
                                        <i className="bi bi-pencil"></i> Edit
                                      </button>
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2"
                                        onClick={() => handleCopyMessage(message.content)}
                                      >
                                        <i className="bi bi-clipboard"></i> Copy
                                      </button>
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2"
                                        onClick={() => handleReplyMessage(message)}
                                      >
                                        <i className="bi bi-reply"></i> Reply
                                      </button>
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2"
                                        onClick={() => handleShowInfo(message.id)}
                                      >
                                        <i className="bi bi-info-circle"></i> Info
                                      </button>
                                      {message.attachmentPath && (
                                        <button
                                          className="dropdown-item small d-flex align-items-center gap-2 text-danger"
                                          onClick={() => handleDeleteAttachment(message.id)}
                                        >
                                          <i className="bi bi-paperclip"></i> Delete Attachment
                                        </button>
                                      )}
                                      <hr className="my-1" />
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2 text-danger"
                                        onClick={() => handleDeleteMessage(message.id)}
                                        style={{ backgroundColor: 'transparent' }}
                                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(220, 53, 69, 0.1)'}
                                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                      >
                                        <i className="bi bi-trash"></i> Delete
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Message bubble */}
                            <div
                              className={`p-2 px-3 rounded-3 ${
                                message.isDeleted 
                                  ? 'bg-secondary bg-opacity-25 text-muted fst-italic'
                                  : isOwnMessage ? 'bg-primary text-white' : 'bg-white border'
                              }`}
                            >
                              {message.isDeleted ? (
                                <p className="mb-1">
                                  <i className="bi bi-slash-circle me-1"></i>
                                  This message was deleted
                                </p>
                              ) : editingMessage === message.id ? (
                                <div>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm mb-2"
                                    value={editContent}
                                    onChange={(e) => setEditContent(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleEditMessage(message.id);
                                      if (e.key === 'Escape') { setEditingMessage(null); setEditContent(''); }
                                    }}
                                    autoFocus
                                  />
                                  <div className="d-flex gap-1">
                                    <button 
                                      className="btn btn-sm btn-light" 
                                      onClick={() => handleEditMessage(message.id)}
                                    >
                                      Save
                                    </button>
                                    <button 
                                      className="btn btn-sm btn-outline-light" 
                                      onClick={() => { setEditingMessage(null); setEditContent(''); }}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {renderAttachment(message, isOwnMessage)}
                                  {message.content && (
                                    <p className="mb-1" style={{ whiteSpace: 'pre-wrap' }}>
                                      {message.content}
                                    </p>
                                  )}
                                  {message.isEdited && (
                                    <div 
                                      className={`${isOwnMessage ? 'text-white-50' : 'text-muted'}`}
                                      style={{ fontSize: '0.65rem' }}
                                    >
                                      (edited)
                                    </div>
                                  )}
                                </>
                              )}
                              <div 
                                className={`d-flex align-items-center justify-content-end gap-1 ${
                                  isOwnMessage ? 'text-white-50' : 'text-muted'
                                }`}
                                style={{ fontSize: '0.7rem' }}
                              >
                                <span>
                                  {new Date(message.createdAt).toLocaleTimeString([], { 
                                    hour: '2-digit', 
                                    minute: '2-digit' 
                                  })}
                                </span>
                                {isOwnMessage && (
                                  <i className={`bi ${message.read ? 'bi-check2-all' : 'bi-check2'}`}></i>
                                )}
                              </div>
                              
                              {/* Reactions display */}
                              {Object.keys(groupedReactions).length > 0 && (
                                <div className="d-flex flex-wrap gap-1 mt-1">
                                  {Object.entries(groupedReactions).map(([emoji, reactions]) => {
                                    const hasMyReaction = reactions.some(r => r.userId === user?.username);
                                    return (
                                      <button
                                        key={emoji}
                                        className={`btn btn-sm ${hasMyReaction ? 'btn-primary' : 'btn-outline-secondary'} rounded-pill py-0 px-2`}
                                        style={{ fontSize: '0.75rem' }}
                                        onClick={() => hasMyReaction 
                                          ? handleRemoveReaction(message.id, emoji) 
                                          : handleAddReaction(message.id, emoji)
                                        }
                                        title={reactions.map(r => r.user.displayName || r.user.username).join(', ')}
                                      >
                                        {emoji} {reactions.length}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Actions dropdown - shown after message for other's messages */}
                            {!isOwnMessage && (
                              <div 
                                className="message-actions d-flex align-items-center gap-1" 
                                style={{ 
                                  opacity: activeDropdown === message.id || showEmojiPicker === message.id ? 1 : 0, 
                                  transition: 'opacity 0.2s' 
                                }}
                              >
                                {/* Emoji reaction button */}
                                <div className="position-relative">
                                  <button
                                    className="btn btn-sm btn-light rounded-circle p-1"
                                    style={{ width: '28px', height: '28px', fontSize: '0.8rem' }}
                                    onClick={() => setShowEmojiPicker(showEmojiPicker === message.id ? null : message.id)}
                                    title="React"
                                  >
                                    😊
                                  </button>
                                  {showEmojiPicker === message.id && (
                                    <div 
                                      className="position-absolute bg-white border rounded shadow-sm p-1 d-flex gap-1 flex-wrap"
                                      style={{ 
                                        bottom: '100%', 
                                        left: 0, 
                                        marginBottom: '4px', 
                                        width: '180px',
                                        zIndex: 1000 
                                      }}
                                    >
                                      {EMOJI_OPTIONS.map(emoji => (
                                        <button
                                          key={emoji}
                                          className="btn btn-sm btn-light p-1"
                                          style={{ fontSize: '1rem' }}
                                          onClick={() => handleAddReaction(message.id, emoji)}
                                        >
                                          {emoji}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                                {/* 3-dot menu for other's messages */}
                                <div className="position-relative">
                                  <button
                                    className="btn btn-sm btn-light rounded-circle p-1 d-flex align-items-center justify-content-center"
                                    style={{ width: '28px', height: '28px', fontSize: '1rem', lineHeight: 1 }}
                                    onClick={() => setActiveDropdown(activeDropdown === message.id ? null : message.id)}
                                    title="More options"
                                  >
                                    ⋯
                                  </button>
                                  {activeDropdown === message.id && !message.isDeleted && (
                                    <div 
                                      className="position-absolute bg-white border rounded shadow-sm py-1"
                                      style={{ 
                                        bottom: '100%', 
                                        left: 0, 
                                        marginBottom: '4px',
                                        minWidth: '120px',
                                        zIndex: 1000 
                                      }}
                                    >
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2"
                                        onClick={() => handleCopyMessage(message.content)}
                                      >
                                        <i className="bi bi-clipboard"></i> Copy
                                      </button>
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2"
                                        onClick={() => handleReplyMessage(message)}
                                      >
                                        <i className="bi bi-reply"></i> Reply
                                      </button>
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2"
                                        onClick={() => handleShowInfo(message.id)}
                                      >
                                        <i className="bi bi-info-circle"></i> Info
                                      </button>
                                      <hr className="my-1" />
                                      <button
                                        className="dropdown-item small d-flex align-items-center gap-2 text-danger"
                                        onClick={() => handleDeleteMessage(message.id)}
                                        style={{ backgroundColor: 'transparent' }}
                                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(220, 53, 69, 0.1)'}
                                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                      >
                                        <i className="bi bi-trash"></i> Delete
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Input */}
              <div className="bg-white border-top p-3">
                {/* Reply preview */}
                {replyingTo && (
                  <div className="mb-2 p-2 bg-light rounded d-flex align-items-center justify-content-between border-start border-primary border-3">
                    <div className="overflow-hidden">
                      <div className="small fw-semibold text-primary">
                        Replying to {replyingTo.sender.displayName || replyingTo.sender.username}
                      </div>
                      <div className="text-truncate small text-muted">
                        {replyingTo.content || '📎 Attachment'}
                      </div>
                    </div>
                    <button 
                      type="button" 
                      className="btn btn-sm btn-close" 
                      onClick={() => setReplyingTo(null)}
                    ></button>
                  </div>
                )}
                {attachment && (
                  <div className="mb-2 p-2 bg-light rounded d-flex align-items-center justify-content-between">
                    <div className="d-flex align-items-center overflow-hidden">
                      <i className="bi bi-paperclip me-2"></i>
                      <span className="text-truncate small">{attachment.name}</span>
                    </div>
                    <button 
                      type="button" 
                      className="btn btn-sm btn-close" 
                      onClick={removeAttachment}
                    ></button>
                  </div>
                )}
                <form onSubmit={replyingTo ? sendReplyMessage : sendMessage} className="d-flex gap-2 align-items-end">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    className="d-none"
                    accept="*/*"
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach file"
                  >
                    <i className="bi bi-paperclip"></i>
                  </button>
                  <input
                    type="text"
                    className="form-control"
                    placeholder={replyingTo ? "Type your reply..." : "Type a message..."}
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    disabled={sending}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={(!newMessage.trim() && !attachment) || sending}
                  >
                    {sending ? (
                      <span className="spinner-border spinner-border-sm" role="status">
                        <span className="visually-hidden">Sending...</span>
                      </span>
                    ) : (
                      replyingTo ? 'Reply' : 'Send'
                    )}
                  </button>
                </form>
              </div>
            </>
          ) : (
            /* No conversation selected */
            <div className="d-flex flex-column align-items-center justify-content-center h-100 text-muted">
              <i className="bi bi-chat-square-text" style={{ fontSize: '4rem' }}></i>
              <h5 className="mt-3">Select a conversation</h5>
              <p className="small">Choose from your existing conversations or start a new one.</p>
            </div>
          )}
        </div>
      </div>

      {/* Message Info Modal */}
      {showInfoModal && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setShowInfoModal(false)}>
          <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">Message Info</h5>
                <button type="button" className="btn-close" onClick={() => setShowInfoModal(false)}></button>
              </div>
              <div className="modal-body">
                {loadingInfo ? (
                  <div className="text-center py-3">
                    <div className="spinner-border text-primary" role="status">
                      <span className="visually-hidden">Loading...</span>
                    </div>
                  </div>
                ) : messageInfo ? (
                  <div>
                    <div className="mb-3">
                      <label className="form-label fw-semibold small text-muted">Message</label>
                      <div className="p-2 bg-light rounded">
                        {messageInfo.isDeleted ? (
                          <span className="text-muted fst-italic">This message was deleted</span>
                        ) : (
                          messageInfo.content || '📎 Attachment only'
                        )}
                      </div>
                    </div>
                    <div className="row g-3">
                      <div className="col-6">
                        <label className="form-label fw-semibold small text-muted">Sent</label>
                        <div className="small">{formatFullDate(messageInfo.createdAt)}</div>
                      </div>
                      <div className="col-6">
                        <label className="form-label fw-semibold small text-muted">From</label>
                        <div className="small">{messageInfo.sender.displayName || messageInfo.sender.username}</div>
                      </div>
                      <div className="col-6">
                        <label className="form-label fw-semibold small text-muted">Read</label>
                        <div className="small">
                          {messageInfo.read ? (
                            <>
                              <i className="bi bi-check2-all text-primary me-1"></i>
                              {formatFullDate(messageInfo.readAt)}
                            </>
                          ) : (
                            <>
                              <i className="bi bi-check2 text-muted me-1"></i>
                              Not yet
                            </>
                          )}
                        </div>
                      </div>
                      {messageInfo.isEdited && (
                        <div className="col-6">
                          <label className="form-label fw-semibold small text-muted">Edited</label>
                          <div className="small">{formatFullDate(messageInfo.editedAt)}</div>
                        </div>
                      )}
                    </div>
                    {messageInfo.reactions && messageInfo.reactions.length > 0 && (
                      <div className="mt-3">
                        <label className="form-label fw-semibold small text-muted">Reactions</label>
                        <div className="d-flex flex-wrap gap-2">
                          {messageInfo.reactions.map((reaction) => (
                            <span key={reaction.id} className="badge bg-light text-dark">
                              {reaction.emoji} {reaction.user.displayName || reaction.user.username}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-muted py-3">Could not load message info</div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowInfoModal(false)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
