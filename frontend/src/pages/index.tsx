import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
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
  mediaType?: string;
  createdAt: string;
  updatedAt: string;
  author: {
    username: string;
    displayName: string | null;
    profilePicture?: string;
  };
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
    } catch (err) {
      console.error(err);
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
        <title>Home - Final Project</title>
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

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="mb-4">
          <div className="input-group">
            <input
              type="text"
              className="form-control"
              placeholder="Search posts..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <button type="submit" className="btn btn-outline-primary">
              Search
            </button>
            {search && (
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => { setSearch(''); setSearchInput(''); setPage(1); }}
              >
                Clear
              </button>
            )}
          </div>
        </form>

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
                      <div className="d-flex justify-content-between align-items-center border-top pt-3">
                        <div className="d-flex gap-3">
                          {/* Comments */}
                          <Link href={`/posts/${post.id}`} className="text-decoration-none text-muted d-flex align-items-center gap-1">
                            <span>💬</span>
                            <span>{(post._count?.comments || 0) + (post._count?.replies || 0)}</span>
                          </Link>
                          
                          {/* Reposts */}
                          <button
                            className={`btn btn-link text-decoration-none p-0 d-flex align-items-center gap-1 ${post.reposted ? 'text-success' : 'text-muted'}`}
                            onClick={() => handleRepost(post.id, !!post.reposted)}
                            disabled={!user}
                          >
                            <span>🔄</span>
                            <span>{post._count?.reposts || 0}</span>
                          </button>
                          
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
      </Layout>
    </>
  );
}
