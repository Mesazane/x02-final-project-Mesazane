import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import MentionText from '@/components/MentionText';
import Link from 'next/link';
import Head from 'next/head';
import Image from 'next/image';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface Post {
  id: string;
  content: string;
  mediaPath?: string;
  mediaType?: 'image' | 'video' | 'gif';
  createdAt: string;
  updatedAt: string;
  author: {
    username: string;
    displayName: string | null;
    avatarPath?: string;
    profilePicture?: string;
  };
  replyTo?: Post;
  replies: Post[];
  _count?: {
    likes: number;
    reposts: number;
    replies: number;
    comments: number;
  };
  liked?: boolean;
  reposted?: boolean;
}

interface UserSuggestion {
  username: string;
  displayName: string | null;
  profilePicture?: string;
}

export default function PostDetailPage() {
  const [post, setPost] = useState<Post | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [replyContent, setReplyContent] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  
  // Reply media state
  const [replyMedia, setReplyMedia] = useState<File | null>(null);
  const [replyMediaPreview, setReplyMediaPreview] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const replyFileInputRef = useRef<HTMLInputElement>(null);
  
  // Repost dropdown and quote modal state
  const [showRepostDropdown, setShowRepostDropdown] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [quoteContent, setQuoteContent] = useState('');
  const [isSubmittingQuote, setIsSubmittingQuote] = useState(false);
  
  // Quote media state
  const [quoteMedia, setQuoteMedia] = useState<File | null>(null);
  const [quoteMediaPreview, setQuoteMediaPreview] = useState<string | null>(null);
  const [isUploadingQuoteMedia, setIsUploadingQuoteMedia] = useState(false);
  const quoteFileInputRef = useRef<HTMLInputElement>(null);
  
  // Username tagging state
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<UserSuggestion[]>([]);
  const [mentionStart, setMentionStart] = useState(-1);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { user, accessToken } = useAuth();
  const router = useRouter();
  const { id } = router.query;

  const fetchPost = useCallback(async () => {
    if (!id) return;

    setIsLoading(true);
    setError('');

    try {
      const headers: Record<string, string> = {};
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }
      
      const response = await fetch(`${API_URL}/posts/${id}`, { headers });

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Post not found');
        }
        throw new Error('Failed to fetch post');
      }

      const data = await response.json();
      setPost(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load post');
    } finally {
      setIsLoading(false);
    }
  }, [id, accessToken]);

  useEffect(() => {
    fetchPost();
  }, [fetchPost]);

  // Click outside handler for repost dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (showRepostDropdown) {
        const target = e.target as HTMLElement;
        if (!target.closest('.position-relative')) {
          setShowRepostDropdown(false);
        }
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [showRepostDropdown]);

  // Search users for mentions
  const searchUsers = async (query: string) => {
    if (query.length < 1) {
      setSuggestions([]);
      return;
    }
    try {
      const response = await fetch(`${API_URL}/users/search?q=${encodeURIComponent(query)}&limit=5`);
      if (response.ok) {
        const data = await response.json();
        setSuggestions(data.users || []);
      }
    } catch (err) {
      console.error('Failed to search users:', err);
    }
  };

  const handleReplyChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart;
    setReplyContent(value);

    // Check if we're typing a mention
    const textBeforeCursor = value.slice(0, cursorPos);
    const mentionMatch = textBeforeCursor.match(/@(\w*)$/);
    
    if (mentionMatch) {
      const mentionQuery = mentionMatch[1];
      setMentionStart(cursorPos - mentionQuery.length - 1);
      setShowSuggestions(true);
      setSelectedSuggestionIndex(0);
      searchUsers(mentionQuery);
    } else {
      setShowSuggestions(false);
      setMentionStart(-1);
    }
  };

  const insertMention = (username: string) => {
    if (mentionStart === -1) return;
    
    const before = replyContent.slice(0, mentionStart);
    const after = replyContent.slice(textareaRef.current?.selectionStart || mentionStart);
    const afterMention = after.replace(/^@\w*/, '');
    
    const newContent = `${before}@${username} ${afterMention}`;
    setReplyContent(newContent);
    setShowSuggestions(false);
    setMentionStart(-1);
    
    // Focus back on textarea
    setTimeout(() => {
      if (textareaRef.current) {
        const newPos = before.length + username.length + 2;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showSuggestions || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' && showSuggestions) {
      e.preventDefault();
      insertMention(suggestions[selectedSuggestionIndex].username);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  // Handle reply media selection
  const handleReplyMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setReplyMedia(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setReplyMediaPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeReplyMedia = () => {
    setReplyMedia(null);
    setReplyMediaPreview(null);
    if (replyFileInputRef.current) {
      replyFileInputRef.current.value = '';
    }
  };

  const getMediaType = (file: File): 'image' | 'video' | 'gif' => {
    if (file.type === 'image/gif') return 'gif';
    if (file.type.startsWith('video/')) return 'video';
    return 'image';
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this post?')) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/posts/${id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete post');
      }

      router.push('/');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete post');
    }
  };

  const handleLike = async () => {
    if (!user || !post) return;
    try {
      const isLiked = post.liked;
      const response = await fetch(`${API_URL}/posts/${post.id}/like`, {
        method: isLiked ? 'DELETE' : 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (response.ok) {
        setPost({
          ...post,
          liked: !isLiked,
          _count: {
            ...post._count!,
            likes: (post._count?.likes || 0) + (isLiked ? -1 : 1),
          },
        });
      }
    } catch (err) {
      console.error('Failed to like post:', err);
    }
  };

  const handleRepost = async () => {
    if (!user || !post) return;
    setShowRepostDropdown(false);
    try {
      const isReposted = post.reposted;
      const response = await fetch(`${API_URL}/posts/${post.id}/repost`, {
        method: isReposted ? 'DELETE' : 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (response.ok) {
        setPost({
          ...post,
          reposted: !isReposted,
          _count: {
            ...post._count!,
            reposts: (post._count?.reposts || 0) + (isReposted ? -1 : 1),
          },
        });
      }
    } catch (err) {
      console.error('Failed to repost:', err);
    }
  };

  const openQuoteModal = () => {
    setShowRepostDropdown(false);
    setQuoteContent('');
    setQuoteMedia(null);
    setQuoteMediaPreview(null);
    setShowQuoteModal(true);
  };

  const handleQuoteMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setQuoteMedia(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setQuoteMediaPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeQuoteMedia = () => {
    setQuoteMedia(null);
    setQuoteMediaPreview(null);
    if (quoteFileInputRef.current) {
      quoteFileInputRef.current.value = '';
    }
  };

  const handleQuoteRepost = async () => {
    if (!user || !post || !quoteContent.trim()) return;
    setIsSubmittingQuote(true);
    try {
      let mediaPath = undefined;
      let mediaType = undefined;
      
      // Upload media if present
      if (quoteMedia) {
        setIsUploadingQuoteMedia(true);
        const formData = new FormData();
        formData.append('file', quoteMedia);
        
        const uploadResponse = await fetch(`${API_URL}/upload/media`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: formData,
        });
        
        if (uploadResponse.ok) {
          const uploadData = await uploadResponse.json();
          mediaPath = uploadData.mediaPath;
          mediaType = getMediaType(quoteMedia);
        }
        setIsUploadingQuoteMedia(false);
      }
      
      const response = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          content: quoteContent,
          quotedPostId: post.id,
          mediaPath,
          mediaType,
        }),
      });
      if (response.ok) {
        setShowQuoteModal(false);
        setQuoteContent('');
        setQuoteMedia(null);
        setQuoteMediaPreview(null);
        // Refresh to show updated count
        fetchPost();
      }
    } catch (err) {
      console.error('Failed to quote repost:', err);
    } finally {
      setIsSubmittingQuote(false);
      setIsUploadingQuoteMedia(false);
    }
  };

  const handleAddReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !replyContent.trim()) return;
    
    setIsSubmittingReply(true);
    try {
      let mediaPath = undefined;
      let mediaType = undefined;
      
      // Upload media if present
      if (replyMedia) {
        setIsUploadingMedia(true);
        const formData = new FormData();
        formData.append('file', replyMedia);
        
        const uploadResponse = await fetch(`${API_URL}/upload/media`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: formData,
        });
        
        if (uploadResponse.ok) {
          const uploadData = await uploadResponse.json();
          mediaPath = uploadData.mediaPath;
          mediaType = getMediaType(replyMedia);
        }
        setIsUploadingMedia(false);
      }
      
      const response = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ 
          content: replyContent,
          replyToId: id,
          mediaPath,
          mediaType
        }),
      });
      if (response.ok) {
        setReplyContent('');
        removeReplyMedia();
        // Refresh the post to get updated replies
        fetchPost();
      }
    } catch (err) {
      console.error('Failed to add reply:', err);
    } finally {
      setIsSubmittingReply(false);
      setIsUploadingMedia(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  const renderMedia = (mediaPath?: string, mediaType?: string) => {
    if (!mediaPath) return null;
    const mediaUrl = `${API_URL}/uploads/${mediaPath}`;
    
    if (mediaType === 'video') {
      return (
        <div className="mb-3">
          <video
            src={mediaUrl}
            controls
            className="rounded w-100"
            style={{ maxHeight: '500px' }}
          />
        </div>
      );
    } else if (mediaType === 'gif') {
      return (
        <div className="mb-3">
          <img
            src={mediaUrl}
            alt="GIF"
            className="rounded img-fluid"
            style={{ maxHeight: '500px' }}
          />
        </div>
      );
    } else {
      return (
        <div className="mb-3">
          <Image
            src={mediaUrl}
            alt="Post media"
            width={600}
            height={400}
            className="rounded"
            style={{ objectFit: 'cover', maxWidth: '100%', height: 'auto' }}
          />
        </div>
      );
    }
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      </Layout>
    );
  }

  if (error || !post) {
    return (
      <Layout>
        <div className="alert alert-danger" role="alert">
          {error || 'Post not found'}
        </div>
        <Link href="/" className="btn btn-secondary">
          Back to Home
        </Link>
      </Layout>
    );
  }

  return (
    <>
      <Head>
        <title>Post by {post.author.displayName || post.author.username} - Final Project</title>
      </Head>
      <Layout>
        <div className="mb-4">
          <Link href="/" className="btn btn-outline-secondary btn-sm">
            ← Back to Posts
          </Link>
        </div>

        {/* Reply To Context */}
        {post.replyTo && (
          <div className="card mb-3 border-secondary">
            <div className="card-body bg-light">
              <small className="text-muted">Replying to:</small>
              <div className="mt-2">
                <strong className="text-primary">
                  {post.replyTo.author.displayName || post.replyTo.author.username}
                </strong>
                <span className="text-muted ms-2">@{post.replyTo.author.username}</span>
                <p className="mb-0 mt-1">
                  <MentionText content={post.replyTo.content} />
                </p>
                <Link href={`/posts/${post.replyTo.id}`} className="btn btn-sm btn-link p-0 mt-1">
                  View original post
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Main Post */}
        <div className="card mb-4">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-start mb-3">
              <Link href={`/profile/${post.author.username}`} className="text-decoration-none">
                <div className="d-flex align-items-center">
                  {(post.author.avatarPath || post.author.profilePicture) ? (
                    <img
                      src={`${API_URL}/uploads/${post.author.avatarPath || post.author.profilePicture}`}
                      alt={post.author.username}
                      className="rounded-circle me-2"
                      width={48}
                      height={48}
                      style={{ objectFit: 'cover' }}
                    />
                  ) : (
                    <div className="rounded-circle bg-primary d-flex align-items-center justify-content-center me-2" 
                         style={{ width: 48, height: 48 }}>
                      <span className="text-white fw-bold">
                        {(post.author.displayName || post.author.username).charAt(0).toUpperCase()}
                      </span>
                    </div>
                  )}
                  <div>
                    <h5 className="text-primary mb-0">
                      {post.author.displayName || post.author.username}
                    </h5>
                    <small className="text-muted">@{post.author.username}</small>
                  </div>
                </div>
              </Link>
              <small className="text-muted">{formatDate(post.createdAt)}</small>
            </div>

            <p className="card-text fs-5">
              <MentionText content={post.content} />
            </p>

            {renderMedia(post.mediaPath, post.mediaType)}

            {post.updatedAt !== post.createdAt && (
              <small className="text-muted d-block mb-2">Edited: {formatDate(post.updatedAt)}</small>
            )}

            {/* Social Interaction Buttons */}
            <div className="d-flex gap-4 py-3 border-top border-bottom mb-3">
              <button
                className={`btn btn-sm ${post.liked ? 'btn-danger' : 'btn-outline-danger'}`}
                onClick={handleLike}
                disabled={!user}
              >
                ❤️ {post._count?.likes || 0}
              </button>
              <div className="position-relative">
                <button
                  className={`btn btn-sm ${post.reposted ? 'btn-success' : 'btn-outline-success'}`}
                  onClick={() => user && setShowRepostDropdown(!showRepostDropdown)}
                  disabled={!user}
                >
                  🔄 {post._count?.reposts || 0}
                </button>
                {showRepostDropdown && (
                  <div
                    className="position-absolute bg-white border rounded shadow-sm"
                    style={{ bottom: '100%', left: 0, minWidth: '150px', zIndex: 1000, marginBottom: '5px' }}
                  >
                    <button
                      className="dropdown-item d-flex align-items-center gap-2 px-3 py-2"
                      onClick={handleRepost}
                    >
                      🔄 {post.reposted ? 'Undo Repost' : 'Repost'}
                    </button>
                    <button
                      className="dropdown-item d-flex align-items-center gap-2 px-3 py-2"
                      onClick={openQuoteModal}
                    >
                      ✍️ Quote Repost
                    </button>
                  </div>
                )}
              </div>
              <span className="btn btn-sm btn-outline-primary" style={{ cursor: 'default' }}>
                💬 {post.replies?.length || post._count?.replies || 0}
              </span>
            </div>

            <div className="d-flex justify-content-end">
              {user && user.username === post.author.username && (
                <div>
                  <Link
                    href={`/posts/${post.id}/edit`}
                    className="btn btn-outline-warning me-2"
                  >
                    Edit
                  </Link>
                  <button className="btn btn-outline-danger" onClick={handleDelete}>
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Replies Section */}
        <div className="card">
          <div className="card-header">
            <h5 className="mb-0">💬 Replies ({post.replies?.length || 0})</h5>
          </div>
          <div className="card-body">
            {/* Reply Form */}
            {user ? (
              <form onSubmit={handleAddReply} className="mb-4">
                <div className="d-flex gap-3">
                  {user.profilePicture ? (
                    <img
                      src={`${API_URL}/uploads/${user.profilePicture}`}
                      alt={user.username}
                      className="rounded-circle flex-shrink-0"
                      width={40}
                      height={40}
                      style={{ objectFit: 'cover' }}
                    />
                  ) : (
                    <div 
                      className="rounded-circle bg-primary d-flex align-items-center justify-content-center flex-shrink-0" 
                      style={{ width: 40, height: 40 }}
                    >
                      <span className="text-white fw-bold">
                        {(user.displayName || user.username).charAt(0).toUpperCase()}
                      </span>
                    </div>
                  )}
                  <div className="flex-grow-1 position-relative">
                    <textarea
                      ref={textareaRef}
                      className="form-control"
                      placeholder={`Reply to @${post.author.username}... (Use @ to mention users)`}
                      value={replyContent}
                      onChange={handleReplyChange}
                      onKeyDown={handleKeyDown}
                      rows={3}
                    />
                    
                    {/* Username Suggestions Dropdown */}
                    {showSuggestions && suggestions.length > 0 && (
                      <div 
                        className="position-absolute bg-white border rounded shadow-sm w-100"
                        style={{ top: '100%', left: 0, zIndex: 1000, maxHeight: '200px', overflowY: 'auto' }}
                      >
                        {suggestions.map((suggestion, index) => (
                          <div
                            key={suggestion.username}
                            className={`d-flex align-items-center gap-2 p-2 cursor-pointer ${
                              index === selectedSuggestionIndex ? 'bg-primary text-white' : 'hover-bg-light'
                            }`}
                            style={{ cursor: 'pointer' }}
                            onClick={() => insertMention(suggestion.username)}
                            onMouseEnter={() => setSelectedSuggestionIndex(index)}
                          >
                            <div 
                              className="rounded-circle bg-secondary d-flex align-items-center justify-content-center flex-shrink-0" 
                              style={{ width: 32, height: 32 }}
                            >
                              {suggestion.profilePicture ? (
                                <img
                                  src={`${API_URL}/uploads/${suggestion.profilePicture}`}
                                  alt={suggestion.username}
                                  className="rounded-circle"
                                  width={32}
                                  height={32}
                                  style={{ objectFit: 'cover' }}
                                />
                              ) : (
                                <span className="text-white small">
                                  {(suggestion.displayName || suggestion.username).charAt(0).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div>
                              <div className="fw-bold">{suggestion.displayName || suggestion.username}</div>
                              <small className={index === selectedSuggestionIndex ? 'text-white-50' : 'text-muted'}>
                                @{suggestion.username}
                              </small>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    
                    {/* Media Preview */}
                    {replyMediaPreview && (
                      <div className="mt-2 position-relative d-inline-block">
                        {replyMedia?.type.startsWith('video/') ? (
                          <video
                            src={replyMediaPreview}
                            className="rounded"
                            style={{ maxHeight: '200px', maxWidth: '100%' }}
                            controls
                          />
                        ) : (
                          <img
                            src={replyMediaPreview}
                            alt="Preview"
                            className="rounded"
                            style={{ maxHeight: '200px', maxWidth: '100%' }}
                          />
                        )}
                        <button
                          type="button"
                          className="btn btn-danger btn-sm position-absolute"
                          style={{ top: 5, right: 5 }}
                          onClick={removeReplyMedia}
                        >
                          ✕
                        </button>
                      </div>
                    )}
                    
                    <div className="d-flex justify-content-between align-items-center mt-2">
                      <div className="d-flex align-items-center gap-2">
                        <input
                          type="file"
                          ref={replyFileInputRef}
                          className="d-none"
                          accept="image/*,video/*,.gif"
                          onChange={handleReplyMediaChange}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm"
                          onClick={() => replyFileInputRef.current?.click()}
                          disabled={isSubmittingReply}
                        >
                          📷 Media
                        </button>
                        <small className="text-muted">
                          💡 Tip: Type @ to mention someone
                        </small>
                      </div>
                      <button 
                        type="submit" 
                        className="btn btn-primary"
                        disabled={isSubmittingReply || isUploadingMedia || !replyContent.trim()}
                      >
                        {isUploadingMedia ? 'Uploading...' : isSubmittingReply ? 'Posting...' : 'Reply'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            ) : (
              <div className="alert alert-light mb-4">
                <Link href="/auth/login" className="alert-link">Log in</Link> to reply to this post.
              </div>
            )}

            {/* Replies List */}
            {!post.replies || post.replies.length === 0 ? (
              <p className="text-muted mb-0">No replies yet. Be the first to reply!</p>
            ) : (
              <div className="border-start border-3 border-primary ps-3">
                {post.replies.map((reply) => (
                  <div key={reply.id} className="card mb-3 border-0 bg-light">
                    <div className="card-body py-3">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <Link href={`/profile/${reply.author.username}`} className="text-decoration-none">
                          <div className="d-flex align-items-center">
                            {(reply.author.avatarPath || reply.author.profilePicture) ? (
                              <img
                                src={`${API_URL}/uploads/${reply.author.avatarPath || reply.author.profilePicture}`}
                                alt={reply.author.username}
                                className="rounded-circle me-2"
                                width={36}
                                height={36}
                                style={{ objectFit: 'cover' }}
                              />
                            ) : (
                              <div className="rounded-circle bg-secondary d-flex align-items-center justify-content-center me-2" 
                                   style={{ width: 36, height: 36 }}>
                                <span className="text-white small">
                                  {(reply.author.displayName || reply.author.username).charAt(0).toUpperCase()}
                                </span>
                              </div>
                            )}
                            <div>
                              <strong className="text-primary">
                                {reply.author.displayName || reply.author.username}
                              </strong>
                              <span className="text-muted ms-2 small">@{reply.author.username}</span>
                            </div>
                          </div>
                        </Link>
                        <small className="text-muted">{formatDate(reply.createdAt)}</small>
                      </div>
                      <p className="card-text mb-2">
                        <MentionText content={reply.content} />
                      </p>
                      {renderMedia(reply.mediaPath, reply.mediaType)}
                      <Link href={`/posts/${reply.id}`} className="btn btn-sm btn-link p-0">
                        View thread →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Layout>

      {/* Quote Repost Modal */}
      {showQuoteModal && post && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} onClick={() => setShowQuoteModal(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">Quote Repost</h5>
                <button type="button" className="btn-close" onClick={() => setShowQuoteModal(false)}></button>
              </div>
              <div className="modal-body">
                <textarea
                  className="form-control mb-3"
                  rows={3}
                  placeholder="Add your thoughts..."
                  value={quoteContent}
                  onChange={(e) => setQuoteContent(e.target.value)}
                  autoFocus
                />
                
                {/* Media Upload Section */}
                <div className="mb-3">
                  <input
                    type="file"
                    ref={quoteFileInputRef}
                    className="d-none"
                    accept="image/*,video/*,.gif"
                    onChange={handleQuoteMediaChange}
                  />
                  {!quoteMediaPreview ? (
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={() => quoteFileInputRef.current?.click()}
                    >
                      📷 Add Photo/Video
                    </button>
                  ) : (
                    <div className="position-relative d-inline-block">
                      {quoteMedia?.type.startsWith('video/') ? (
                        <video
                          src={quoteMediaPreview}
                          className="img-fluid rounded"
                          style={{ maxHeight: '150px' }}
                          controls
                        />
                      ) : (
                        <img
                          src={quoteMediaPreview}
                          alt="Preview"
                          className="img-fluid rounded"
                          style={{ maxHeight: '150px' }}
                        />
                      )}
                      <button
                        type="button"
                        className="btn btn-danger btn-sm position-absolute top-0 end-0 m-1"
                        onClick={removeQuoteMedia}
                        style={{ borderRadius: '50%', width: '24px', height: '24px', padding: 0 }}
                      >
                        ×
                      </button>
                    </div>
                  )}
                </div>
                
                {/* Quoted Post Preview */}
                <div className="border rounded p-3 bg-light">
                  <div className="d-flex align-items-center mb-2">
                    {(post.author.avatarPath || post.author.profilePicture) ? (
                      <img
                        src={`${API_URL}/uploads/${post.author.avatarPath || post.author.profilePicture}`}
                        alt={post.author.username}
                        className="rounded-circle me-2"
                        width={24}
                        height={24}
                        style={{ objectFit: 'cover' }}
                      />
                    ) : (
                      <div className="rounded-circle bg-primary d-flex align-items-center justify-content-center me-2"
                           style={{ width: 24, height: 24 }}>
                        <span className="text-white small">
                          {(post.author.displayName || post.author.username).charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                    <strong className="small">{post.author.displayName || post.author.username}</strong>
                    <span className="text-muted small ms-1">@{post.author.username}</span>
                  </div>
                  <p className="small mb-0 text-truncate" style={{ maxHeight: '60px', overflow: 'hidden' }}>
                    {post.content}
                  </p>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowQuoteModal(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleQuoteRepost}
                  disabled={!quoteContent.trim() || isSubmittingQuote || isUploadingQuoteMedia}
                >
                  {isUploadingQuoteMedia ? 'Uploading...' : isSubmittingQuote ? 'Posting...' : 'Post Quote'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
