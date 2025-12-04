import { useState, FormEvent, ChangeEvent, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';
import Head from 'next/head';
import Image from 'next/image';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface UserSuggestion {
  username: string;
  displayName: string | null;
  profilePicture?: string;
}

export default function NewPostPage() {
  const [content, setContent] = useState('');
  const [media, setMedia] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'gif' | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  // Username tagging state
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<UserSuggestion[]>([]);
  const [mentionStart, setMentionStart] = useState(-1);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { accessToken } = useAuth();
  const router = useRouter();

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

  const handleContentChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart;
    setContent(value);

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
    
    const before = content.slice(0, mentionStart);
    const after = content.slice(textareaRef.current?.selectionStart || mentionStart);
    const afterMention = after.replace(/^@\w*/, '');
    
    const newContent = `${before}@${username} ${afterMention}`;
    setContent(newContent);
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

  const getMediaType = (file: File): 'image' | 'video' | 'gif' | null => {
    if (file.type === 'image/gif') return 'gif';
    if (file.type.startsWith('image/')) return 'image';
    if (file.type.startsWith('video/')) return 'video';
    return null;
  };

  const handleMediaChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const type = getMediaType(file);
      if (!type) {
        setError('Only image, GIF, and video files are allowed');
        return;
      }

      const maxSize = type === 'video' ? 50 * 1024 * 1024 : 10 * 1024 * 1024; // 50MB for video, 10MB for images/GIFs
      if (file.size > maxSize) {
        setError(`File must be less than ${type === 'video' ? '50MB' : '10MB'}`);
        return;
      }

      setMedia(file);
      setMediaType(type);
      setMediaPreview(URL.createObjectURL(file));
      setError('');
    }
  };

  const removeMedia = () => {
    setMedia(null);
    setMediaType(null);
    if (mediaPreview) {
      URL.revokeObjectURL(mediaPreview);
      setMediaPreview(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!content.trim()) {
      setError('Content is required');
      return;
    }

    setIsLoading(true);

    try {
      let mediaPath: string | undefined;
      let uploadedMediaType: string | undefined;

      // Upload media first if selected
      if (media) {
        const formData = new FormData();
        formData.append('file', media);

        const uploadResponse = await fetch(`${API_URL}/upload/media`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: formData,
        });

        if (!uploadResponse.ok) {
          throw new Error('Failed to upload media');
        }

        const uploadData = await uploadResponse.json();
        mediaPath = uploadData.mediaPath;
        uploadedMediaType = uploadData.mediaType;
      }

      // Create post
      const response = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ content, mediaPath, mediaType: uploadedMediaType }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to create post');
      }

      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create post');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ProtectedRoute>
      <Head>
        <title>New Post - Final Project</title>
      </Head>
      <Layout>
        <div className="row justify-content-center">
          <div className="col-md-8 col-lg-6">
            <div className="card">
              <div className="card-header">
                <h4 className="mb-0">Create New Post</h4>
              </div>
              <div className="card-body">
                {error && (
                  <div className="alert alert-danger" role="alert">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit}>
                  <div className="mb-3">
                    <label htmlFor="content" className="form-label">
                      Content
                    </label>
                    <div className="position-relative">
                      <textarea
                        ref={textareaRef}
                        className="form-control"
                        id="content"
                        rows={5}
                        value={content}
                        onChange={handleContentChange}
                        onKeyDown={handleKeyDown}
                        placeholder="What's on your mind? Use @ to mention someone"
                        required
                        disabled={isLoading}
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
                              className={`d-flex align-items-center gap-2 p-2 ${
                                index === selectedSuggestionIndex ? 'bg-primary text-white' : ''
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
                    </div>
                    <small className="text-muted">💡 Type @ to mention someone</small>
                  </div>

                  <div className="mb-3">
                    <label htmlFor="media" className="form-label">
                      Media (optional)
                    </label>
                    <input
                      type="file"
                      className="form-control"
                      id="media"
                      accept="image/*,video/*,.gif"
                      onChange={handleMediaChange}
                      disabled={isLoading}
                    />
                    <div className="form-text">
                      Images & GIFs: max 10MB | Videos: max 50MB
                    </div>
                  </div>

                  {mediaPreview && (
                    <div className="mb-3">
                      <div className="position-relative d-inline-block">
                        {mediaType === 'video' ? (
                          <video
                            src={mediaPreview}
                            controls
                            className="rounded"
                            style={{ maxWidth: '100%', maxHeight: '300px' }}
                          />
                        ) : (
                          <Image
                            src={mediaPreview}
                            alt="Preview"
                            width={200}
                            height={200}
                            unoptimized={mediaType === 'gif'}
                            className="rounded"
                            style={{ objectFit: 'cover' }}
                          />
                        )}
                        <button
                          type="button"
                          className="btn btn-danger btn-sm position-absolute top-0 end-0"
                          onClick={removeMedia}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="d-flex gap-2">
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <>
                          <span
                            className="spinner-border spinner-border-sm me-2"
                            role="status"
                          ></span>
                          Creating...
                        </>
                      ) : (
                        'Create Post'
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => router.back()}
                      disabled={isLoading}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    </ProtectedRoute>
  );
}
