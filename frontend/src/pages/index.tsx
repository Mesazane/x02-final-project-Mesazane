import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import MentionText from '@/components/MentionText';
import Link from 'next/link';
import Head from 'next/head';
import Image from 'next/image';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface QuotedPost {
  id: string;
  content: string;
  mediaPath?: string;
  mediaType?: string;
  createdAt: string;
  author: {
    username: string;
    displayName: string | null;
    profilePicture?: string;
  };
}

interface Post {
  id: string;
  content: string;
  mediaPath?: string;
  mediaType?: string;
  createdAt: string;
  updatedAt: string;
  author: {
    username: string;
    displayName: string | null;
    profilePicture?: string;
  };
  quotedPost?: QuotedPost | null;
  _count?: {
    replies: number;
    likes: number;
    reposts: number;
    comments: number;
  };
  liked?: boolean;
  reposted?: boolean;
}

interface PostsResponse {
  posts: Post[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export default function HomePage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  
  // Repost dropdown state
  const [activeRepostDropdown, setActiveRepostDropdown] = useState<string | null>(null);
  
  // Quote repost modal state
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [quotePostId, setQuotePostId] = useState<string | null>(null);
  const [quoteContent, setQuoteContent] = useState('');
  const [quotingPost, setQuotingPost] = useState<Post | null>(null);
  const [isSubmittingQuote, setIsSubmittingQuote] = useState(false);
  
  // Quote media state
  const [quoteMedia, setQuoteMedia] = useState<File | null>(null);
  const [quoteMediaPreview, setQuoteMediaPreview] = useState<string | null>(null);
  const [isUploadingQuoteMedia, setIsUploadingQuoteMedia] = useState(false);
  const quoteFileInputRef = useRef<HTMLInputElement>(null);

  const { user, accessToken } = useAuth();

  const fetchPosts = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '10',
      });
      if (search) params.append('search', search);

      const headers: Record<string, string> = {};
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      const response = await fetch(`${API_URL}/posts?${params}`, { headers });

      if (!response.ok) {
        throw new Error('Failed to fetch posts');
      }

      const data: PostsResponse = await response.json();
      setPosts(data.posts || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load posts');
    } finally {
      setIsLoading(false);
    }
  }, [page, search, accessToken]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

  const handleLike = async (postId: string, liked: boolean) => {
    if (!user) return;

    try {
      const response = await fetch(`${API_URL}/posts/${postId}/like`, {
        method: liked ? 'DELETE' : 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) throw new Error('Failed to like/unlike post');

      setPosts(posts.map(p => {
        if (p.id === postId) {
          return {
            ...p,
            liked: !liked,
            _count: {
              ...p._count!,
              likes: (p._count?.likes || 0) + (liked ? -1 : 1),
            },
          };
        }
        return p;
      }));
    } catch (err) {
      console.error(err);
    }
  };

  const handleRepost = async (postId: string, reposted: boolean) => {
    if (!user) return;

    try {
      const response = await fetch(`${API_URL}/posts/${postId}/repost`, {
        method: reposted ? 'DELETE' : 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) throw new Error('Failed to repost/unrepost');

      setPosts(posts.map(p => {
        if (p.id === postId) {
          return {
            ...p,
            reposted: !reposted,
            _count: {
              ...p._count!,
              reposts: (p._count?.reposts || 0) + (reposted ? -1 : 1),
            },
          };
        }
        return p;
      }));
      setActiveRepostDropdown(null);
    } catch (err) {
      console.error(err);
    }
  };

  const openQuoteModal = (post: Post) => {
    setQuotePostId(post.id);
    setQuotingPost(post);
    setQuoteContent('');
    setQuoteMedia(null);
    setQuoteMediaPreview(null);
    setShowQuoteModal(true);
    setActiveRepostDropdown(null);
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

  const getMediaType = (file: File): 'image' | 'video' | 'gif' => {
    if (file.type === 'image/gif') return 'gif';
    if (file.type.startsWith('video/')) return 'video';
    return 'image';
  };

  const handleQuoteRepost = async () => {
    if (!user || !quotePostId || !quoteContent.trim()) return;
    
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
      
      // Create a new post that quotes the original
      const response = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          content: quoteContent.trim(),
          quotedPostId: quotePostId,
          mediaPath,
          mediaType,
        }),
      });

      if (!response.ok) throw new Error('Failed to create quote post');

      // Reset and refresh
      setShowQuoteModal(false);
      setQuoteContent('');
      setQuotePostId(null);
      setQuotingPost(null);
      setQuoteMedia(null);
      setQuoteMediaPreview(null);
      fetchPosts();
    } catch (err) {
      console.error(err);
      alert('Failed to create quote post');
    } finally {
      setIsSubmittingQuote(false);
      setIsUploadingQuoteMedia(false);
    }
  };

  const handleDelete = async (postId: string) => {
    if (!confirm('Are you sure you want to delete this post?')) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/posts/${postId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to delete post');
      }

      fetchPosts();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete post');
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  const renderMedia = (post: Post) => {
    if (!post.mediaPath) return null;

    const mediaUrl = `${API_URL}/uploads/${post.mediaPath}`;

    if (post.mediaType === 'video' || post.mediaPath.match(/\.(mp4|webm|ogg)$/i)) {
      return (
        <div className="mb-3">
          <video
            src={mediaUrl}
            controls
            className="rounded"
            style={{ maxWidth: '100%', maxHeight: '400px' }}
          />
        </div>
      );
    }

    if (post.mediaType === 'gif' || post.mediaPath.match(/\.gif$/i)) {
      return (
        <div className="mb-3">
          <Image
            src={mediaUrl}
            alt="Post GIF"
            width={400}
            height={300}
            unoptimized
            className="rounded"
            style={{ objectFit: 'contain', maxWidth: '100%', height: 'auto' }}
          />
        </div>
      );
    }

    return (
      <div className="mb-3">
        <Image
          src={mediaUrl}
          alt="Post image"
          width={400}
          height={300}
          className="rounded"
          style={{ objectFit: 'cover', maxWidth: '100%', height: 'auto' }}
        />
      </div>
    );
  };

  return (
    <>
      <Head>
        <title>Home - MessyX</title>
      </Head>
      <Layout>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h1>Posts</h1>
          {user && (
            <Link href="/posts/new" className="btn btn-primary">
              + New Post
            </Link>
          )}
        </div>



        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        {isLoading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        ) : posts.length === 0 ? (
          <div className="alert alert-info">
            No posts yet. {user ? 'Be the first to create one!' : 'Login to create a post!'}
          </div>
        ) : (
          <>
            <div className="row">
              {posts.map((post) => (
                <div key={post.id} className="col-12 mb-3">
                  <div className="card">
                    <div className="card-body">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <Link href={`/profile/${post.author.username}`} className="d-flex align-items-center text-decoration-none">
                          {post.author.profilePicture ? (
                            <img
                              src={`${API_URL}/uploads/${post.author.profilePicture}`}
                              alt={post.author.username}
                              className="rounded-circle me-2"
                              width={40}
                              height={40}
                              style={{ objectFit: 'cover' }}
                            />
                          ) : (
                            <div 
                              className="rounded-circle bg-primary d-flex align-items-center justify-content-center me-2" 
                              style={{ width: 40, height: 40 }}
                            >
                              <span className="text-white fw-bold">
                                {(post.author.displayName || post.author.username).charAt(0).toUpperCase()}
                              </span>
                            </div>
                          )}
                          <div>
                            <strong className="text-primary">
                              {post.author.displayName || post.author.username}
                            </strong>
                            <span className="text-muted ms-2">@{post.author.username}</span>
                          </div>
                        </Link>
                        <small className="text-muted">{formatDate(post.createdAt)}</small>
                      </div>
                      <p className="card-text">
                        <MentionText content={post.content} />
                      </p>
                      {renderMedia(post)}
                      
                      {/* Quoted Post */}
                      {post.quotedPost && (
                        <Link 
                          href={`/posts/${post.quotedPost.id}`} 
                          className="text-decoration-none"
                        >
                          <div className="border rounded p-3 mb-3 bg-light">
                            <div className="d-flex align-items-center mb-2">
                              {post.quotedPost.author.profilePicture ? (
                                <img
                                  src={`${API_URL}/uploads/${post.quotedPost.author.profilePicture}`}
                                  alt={post.quotedPost.author.username}
                                  className="rounded-circle me-2"
                                  width={24}
                                  height={24}
                                  style={{ objectFit: 'cover' }}
                                />
                              ) : (
                                <div 
                                  className="rounded-circle bg-secondary d-flex align-items-center justify-content-center me-2" 
                                  style={{ width: 24, height: 24 }}
                                >
                                  <span className="text-white small">
                                    {(post.quotedPost.author.displayName || post.quotedPost.author.username).charAt(0).toUpperCase()}
                                  </span>
                                </div>
                              )}
                              <strong className="small text-dark">{post.quotedPost.author.displayName || post.quotedPost.author.username}</strong>
                              <span className="text-muted small ms-1">@{post.quotedPost.author.username}</span>
                            </div>
                            <p className="small mb-0 text-dark" style={{ 
                              overflow: 'hidden', 
                              textOverflow: 'ellipsis',
                              display: '-webkit-box',
                              WebkitLineClamp: 3,
                              WebkitBoxOrient: 'vertical'
                            }}>
                              <MentionText content={post.quotedPost.content} />
                            </p>
                            {post.quotedPost.mediaPath && (
                              <div className="mt-2">
                                <img
                                  src={`${API_URL}/uploads/${post.quotedPost.mediaPath}`}
                                  alt="Quoted post media"
                                  className="rounded"
                                  style={{ maxHeight: '100px', maxWidth: '100%', objectFit: 'cover' }}
                                />
                              </div>
                            )}
                          </div>
                        </Link>
                      )}
                      
                      <div className="d-flex justify-content-between align-items-center border-top pt-3">
                        <div className="d-flex gap-3">
                          {/* Comments */}
                          <Link href={`/posts/${post.id}`} className="text-decoration-none text-muted d-flex align-items-center gap-1">
                            <span>💬</span>
                            <span>{(post._count?.comments || 0) + (post._count?.replies || 0)}</span>
                          </Link>
                          
                          {/* Reposts - Dropdown */}
                          <div className="position-relative">
                            <button
                              className={`btn btn-link text-decoration-none p-0 d-flex align-items-center gap-1 ${post.reposted ? 'text-success' : 'text-muted'}`}
                              onClick={() => setActiveRepostDropdown(activeRepostDropdown === post.id ? null : post.id)}
                              disabled={!user}
                            >
                              <span>🔄</span>
                              <span>{post._count?.reposts || 0}</span>
                            </button>
                            {activeRepostDropdown === post.id && user && (
                              <div 
                                className="position-absolute bg-white border rounded shadow-sm py-1" 
                                style={{ zIndex: 1000, minWidth: '140px', top: '100%', left: 0 }}
                              >
                                <button
                                  className="dropdown-item d-flex align-items-center gap-2 px-3 py-2"
                                  onClick={() => handleRepost(post.id, !!post.reposted)}
                                >
                                  <span>🔄</span>
                                  <span>{post.reposted ? 'Undo Repost' : 'Repost'}</span>
                                </button>
                                <button
                                  className="dropdown-item d-flex align-items-center gap-2 px-3 py-2"
                                  onClick={() => openQuoteModal(post)}
                                >
                                  <span>💬</span>
                                  <span>Quote Repost</span>
                                </button>
                              </div>
                            )}
                          </div>
                          
                          {/* Likes */}
                          <button
                            className={`btn btn-link text-decoration-none p-0 d-flex align-items-center gap-1 ${post.liked ? 'text-danger' : 'text-muted'}`}
                            onClick={() => handleLike(post.id, !!post.liked)}
                            disabled={!user}
                          >
                            <span>{post.liked ? '❤️' : '🤍'}</span>
                            <span>{post._count?.likes || 0}</span>
                          </button>
                        </div>
                        {user && user.username === post.author.username && (
                          <div>
                            <Link
                              href={`/posts/${post.id}/edit`}
                              className="btn btn-sm btn-outline-warning me-2"
                            >
                              Edit
                            </Link>
                            <button
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => handleDelete(post.id)}
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <nav className="mt-4">
                <ul className="pagination justify-content-center">
                  <li className={`page-item ${page === 1 ? 'disabled' : ''}`}>
                    <button
                      className="page-link"
                      onClick={() => setPage(page - 1)}
                      disabled={page === 1}
                    >
                      Previous
                    </button>
                  </li>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <li key={p} className={`page-item ${page === p ? 'active' : ''}`}>
                      <button className="page-link" onClick={() => setPage(p)}>
                        {p}
                      </button>
                    </li>
                  ))}
                  <li className={`page-item ${page === totalPages ? 'disabled' : ''}`}>
                    <button
                      className="page-link"
                      onClick={() => setPage(page + 1)}
                      disabled={page === totalPages}
                    >
                      Next
                    </button>
                  </li>
                </ul>
              </nav>
            )}
          </>
        )}

        {/* Quote Repost Modal */}
        {showQuoteModal && quotingPost && (
          <div 
            className="modal d-block" 
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            onClick={() => setShowQuoteModal(false)}
          >
            <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Quote Repost</h5>
                  <button 
                    type="button" 
                    className="btn-close" 
                    onClick={() => setShowQuoteModal(false)}
                  ></button>
                </div>
                <div className="modal-body">
                  <textarea
                    className="form-control mb-3"
                    rows={3}
                    placeholder="Add your comment..."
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
                  
                  {/* Preview of quoted post */}
                  <div className="border rounded p-3 bg-light">
                    <div className="d-flex align-items-center mb-2">
                      {quotingPost.author.profilePicture ? (
                        <img
                          src={`${API_URL}/uploads/${quotingPost.author.profilePicture}`}
                          alt={quotingPost.author.username}
                          className="rounded-circle me-2"
                          width={24}
                          height={24}
                          style={{ objectFit: 'cover' }}
                        />
                      ) : (
                        <div 
                          className="rounded-circle bg-primary d-flex align-items-center justify-content-center me-2" 
                          style={{ width: 24, height: 24 }}
                        >
                          <span className="text-white small">
                            {(quotingPost.author.displayName || quotingPost.author.username).charAt(0).toUpperCase()}
                          </span>
                        </div>
                      )}
                      <strong className="small">{quotingPost.author.displayName || quotingPost.author.username}</strong>
                      <span className="text-muted small ms-1">@{quotingPost.author.username}</span>
                    </div>
                    <p className="small mb-0 text-muted" style={{ 
                      overflow: 'hidden', 
                      textOverflow: 'ellipsis',
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical'
                    }}>
                      {quotingPost.content}
                    </p>
                  </div>
                </div>
                <div className="modal-footer">
                  <button 
                    type="button" 
                    className="btn btn-secondary" 
                    onClick={() => setShowQuoteModal(false)}
                  >
                    Cancel
                  </button>
                  <button 
                    type="button" 
                    className="btn btn-primary"
                    onClick={handleQuoteRepost}
                    disabled={!quoteContent.trim() || isSubmittingQuote || isUploadingQuoteMedia}
                  >
                    {isUploadingQuoteMedia ? 'Uploading...' : isSubmittingQuote ? 'Posting...' : 'Post'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Layout>
    </>
  );
}
