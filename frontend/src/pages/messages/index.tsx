import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import Layout from '@/components/Layout';
import { useAuth } from '@/contexts/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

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
  senderId: string;  // This is the username since User's @id is username
}

interface Conversation {
  id: string;
  otherUser: OtherUser;
  lastMessage: LastMessage | null;
  unreadCount: number;
  updatedAt: string;
}

export default function MessagesPage() {
  const { user, accessToken: token } = useAuth();
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [newMessageUsername, setNewMessageUsername] = useState('');
  const [showNewMessage, setShowNewMessage] = useState(false);
  const [error, setError] = useState('');
  
  // User search autocomplete state
  const [userSearchResults, setUserSearchResults] = useState<SearchUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!token) {
      router.push('/login');
      return;
    }
    fetchConversations();
    // Poll for new messages every 10 seconds
    const interval = setInterval(fetchConversations, 10000);
    return () => clearInterval(interval);
  }, [token]);

  // Handle user query parameter for starting a new conversation
  useEffect(() => {
    const targetUser = router.query.user as string;
    if (targetUser && token) {
      setNewMessageUsername(targetUser);
      setShowNewMessage(true);
    }
  }, [router.query.user, token]);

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

  // Search users as user types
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
        // Filter out current user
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
    
    // Debounce the search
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

  const fetchConversations = async () => {
    try {
      const res = await fetch(`${API_URL}/messages/conversations`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        // Backend returns { conversations: [...], pagination: {...} }
        setConversations(data.conversations || []);
      }
    } catch (err) {
      console.error('Error fetching conversations:', err);
    } finally {
      setLoading(false);
    }
  };

  const startNewConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!newMessageUsername.trim()) return;

    try {
      // Send a message to start or open the conversation
      const res = await fetch(`${API_URL}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipientUsername: newMessageUsername.trim(),
          content: '👋', // Default greeting
        }),
      });

      if (res.ok) {
        const data = await res.json();
        router.push(`/messages/${data.conversationId}`);
      } else {
        const errorData = await res.json();
        setError(errorData.message || 'User not found');
      }
    } catch (err) {
      setError('Failed to start conversation');
    }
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
      <div className="container py-4" style={{ maxWidth: '600px' }}>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4 className="mb-0">Messages</h4>
          <button
            className="btn btn-primary rounded-pill"
            onClick={() => setShowNewMessage(!showNewMessage)}
          >
            <i className="bi bi-pencil-square me-2"></i>
            New Message
          </button>
        </div>

        {showNewMessage && (
          <div className="card mb-4">
            <div className="card-body">
              <form onSubmit={startNewConversation}>
                <div className="mb-3">
                  <label className="form-label">Send message to:</label>
                  <div className="position-relative" ref={dropdownRef}>
                    <div className="input-group">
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
                          <span className="spinner-border spinner-border-sm" role="status">
                            <span className="visually-hidden">Searching...</span>
                          </span>
                        </span>
                      )}
                    </div>
                    
                    {/* Autocomplete Dropdown */}
                    {showDropdown && userSearchResults.length > 0 && (
                      <div 
                        className="position-absolute w-100 bg-white border rounded shadow-sm mt-1" 
                        style={{ zIndex: 1000, maxHeight: '250px', overflowY: 'auto' }}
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
                                style={{ width: '36px', height: '36px', objectFit: 'cover' }}
                              />
                            ) : (
                              <div
                                className="rounded-circle d-flex align-items-center justify-content-center text-white me-2"
                                style={{
                                  width: '36px',
                                  height: '36px',
                                  backgroundColor: `hsl(${searchUser.username.charCodeAt(0) * 10}, 70%, 50%)`,
                                  fontSize: '0.9rem',
                                  fontWeight: 'bold',
                                }}
                              >
                                {(searchUser.displayName || searchUser.username).charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div className="fw-semibold">
                                {searchUser.displayName || searchUser.username}
                              </div>
                              <small className="text-muted">@{searchUser.username}</small>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {error && <div className="alert alert-danger py-2">{error}</div>}
                <div className="d-flex gap-2">
                  <button type="submit" className="btn btn-primary">
                    Start Conversation
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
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
          </div>
        )}

        {conversations.length === 0 ? (
          <div className="text-center py-5 text-muted">
            <i className="bi bi-chat-dots" style={{ fontSize: '3rem' }}></i>
            <p className="mt-3">No messages yet</p>
            <p className="small">Start a conversation with someone!</p>
          </div>
        ) : (
          <div className="list-group">
            {conversations.map((conversation) => {
              const otherUser = conversation.otherUser;
              if (!otherUser) return null;

              const displayName = otherUser.displayName || otherUser.username;

              return (
                <Link
                  key={conversation.id}
                  href={`/messages/${conversation.id}`}
                  className={`list-group-item list-group-item-action d-flex align-items-center py-3 ${
                    conversation.unreadCount > 0 ? 'bg-light' : ''
                  }`}
                  style={{ textDecoration: 'none' }}
                >
                  {/* Profile Picture */}
                  <div className="me-3">
                    {otherUser.profilePicture ? (
                      <img
                        src={`${API_URL}/uploads/${otherUser.profilePicture}`}
                        alt={displayName}
                        className="rounded-circle"
                        style={{ width: '50px', height: '50px', objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        className="rounded-circle d-flex align-items-center justify-content-center text-white"
                        style={{
                          width: '50px',
                          height: '50px',
                          backgroundColor: `hsl(${otherUser.username.charCodeAt(0) * 10}, 70%, 50%)`,
                          fontSize: '1.25rem',
                          fontWeight: 'bold',
                        }}
                      >
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>

                  {/* Conversation Info */}
                  <div className="flex-grow-1 overflow-hidden">
                    <div className="d-flex justify-content-between align-items-center">
                      <div className="d-flex align-items-center">
                        <strong className={conversation.unreadCount > 0 ? 'fw-bold' : ''}>
                          {displayName}
                        </strong>
                        <span className="text-muted ms-2 small">@{otherUser.username}</span>
                      </div>
                      {conversation.lastMessage && (
                        <small className="text-muted">
                          {formatTime(conversation.lastMessage.createdAt)}
                        </small>
                      )}
                    </div>
                    <div className="d-flex align-items-center">
                      <p
                        className={`mb-0 text-truncate ${
                          conversation.unreadCount > 0 ? 'fw-semibold text-dark' : 'text-muted'
                        }`}
                        style={{ maxWidth: '300px' }}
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
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
