import { useState, FormEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import Head from 'next/head';
import Link from 'next/link';
import Image from 'next/image';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface Post {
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
  _count?: {
    replies: number;
    likes: number;
    reposts: number;
    comments: number;
  };
}

interface User {
  username: string;
  displayName: string | null;
  bio: string | null;
  profilePicture: string | null;
  _count?: {
    followers: number;
  };
}

export default function SearchPage() {
  const { accessToken } = useAuth();
  const [query, setQuery] = useState('');
  const [searchType, setSearchType] = useState<'posts' | 'users'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const handleSearch = async (e?: FormEvent, newPage: number = 1) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;

    setIsLoading(true);
    setHasSearched(true);
    setPage(newPage);

    try {
      const headers: Record<string, string> = {};
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      if (searchType === 'posts') {
        const response = await fetch(
          `${API_URL}/posts?search=${encodeURIComponent(query)}&page=${newPage}&limit=10`,
          { headers }
        );
        const data = await response.json();
        setPosts(data.posts || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setUsers([]);
      } else {
        const response = await fetch(
          `${API_URL}/users/search?q=${encodeURIComponent(query)}&page=${newPage}&limit=10`,
          { headers }
        );
        const data = await response.json();
        setUsers(data.users || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setPosts([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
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
        <video
          src={mediaUrl}
          controls
          className="rounded mt-2"
          style={{ maxWidth: '100%', maxHeight: '200px' }}
        />
      );
    }

    return (
      <Image
        src={mediaUrl}
        alt="Post media"
        width={200}
        height={150}
        className="rounded mt-2"
        unoptimized={post.mediaType === 'gif'}
        style={{ objectFit: 'cover' }}
      />
    );
  };

  return (
    <>
      <Head>
        <title>Search - Final Project</title>
      </Head>
      <Layout>
        <h1 className="mb-4">Search</h1>

        <form onSubmit={handleSearch} className="mb-4">
          <div className="row g-2">
            <div className="col-md-8">
              <input
                type="text"
                className="form-control"
                placeholder="Search..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="col-md-2">
              <select
                className="form-select"
                value={searchType}
                onChange={(e) => setSearchType(e.target.value as 'posts' | 'users')}
              >
                <option value="posts">Posts</option>
                <option value="users">Users</option>
              </select>
            </div>
            <div className="col-md-2">
              <button type="submit" className="btn btn-primary w-100" disabled={isLoading}>
                {isLoading ? 'Searching...' : 'Search'}
              </button>
            </div>
          </div>
        </form>

        {isLoading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        ) : hasSearched ? (
          <>
            {searchType === 'posts' ? (
              posts.length === 0 ? (
                <div className="alert alert-info">No posts found.</div>
              ) : (
                <div className="row">
                  {posts.map((post) => (
                    <div key={post.id} className="col-12 mb-3">
                      <div className="card">
                        <div className="card-body">
                          <div className="d-flex justify-content-between align-items-start mb-2">
                            <Link
                              href={`/profile/${post.author.username}`}
                              className="text-decoration-none"
                            >
                              <strong className="text-primary">
                                {post.author.displayName || post.author.username}
                              </strong>
                              <span className="text-muted ms-2">@{post.author.username}</span>
                            </Link>
                            <small className="text-muted">{formatDate(post.createdAt)}</small>
                          </div>
                          <p style={{ whiteSpace: 'pre-wrap' }}>{post.content}</p>
                          {renderMedia(post)}
                          <div className="d-flex gap-3 text-muted small mt-2">
                            <span>💬 {(post._count?.comments || 0) + (post._count?.replies || 0)}</span>
                            <span>🔄 {post._count?.reposts || 0}</span>
                            <span>❤️ {post._count?.likes || 0}</span>
                          </div>
                          <Link href={`/posts/${post.id}`} className="stretched-link" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : users.length === 0 ? (
              <div className="alert alert-info">No users found.</div>
            ) : (
              <div className="list-group">
                {users.map((u) => (
                  <Link
                    key={u.username}
                    href={`/profile/${u.username}`}
                    className="list-group-item list-group-item-action d-flex align-items-center gap-3"
                  >
                    <div
                      className="rounded-circle bg-secondary d-flex align-items-center justify-content-center text-white"
                      style={{ width: '60px', height: '60px', flexShrink: 0 }}
                    >
                      {u.profilePicture ? (
                        <Image
                          src={`${API_URL}/uploads/${u.profilePicture}`}
                          alt={u.username}
                          width={60}
                          height={60}
                          className="rounded-circle"
                          style={{ objectFit: 'cover' }}
                        />
                      ) : (
                        <span className="fs-4">{(u.displayName || u.username)[0].toUpperCase()}</span>
                      )}
                    </div>
                    <div>
                      <strong>{u.displayName || u.username}</strong>
                      <div className="text-muted small">@{u.username}</div>
                      {u.bio && <div className="small mt-1">{u.bio}</div>}
                      {u._count && (
                        <div className="small text-muted mt-1">
                          {u._count.followers} followers
                        </div>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <nav className="mt-4">
                <ul className="pagination justify-content-center">
                  <li className={`page-item ${page === 1 ? 'disabled' : ''}`}>
                    <button
                      className="page-link"
                      onClick={() => handleSearch(undefined, page - 1)}
                      disabled={page === 1}
                    >
                      Previous
                    </button>
                  </li>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <li key={p} className={`page-item ${page === p ? 'active' : ''}`}>
                      <button className="page-link" onClick={() => handleSearch(undefined, p)}>
                        {p}
                      </button>
                    </li>
                  ))}
                  <li className={`page-item ${page === totalPages ? 'disabled' : ''}`}>
                    <button
                      className="page-link"
                      onClick={() => handleSearch(undefined, page + 1)}
                      disabled={page === totalPages}
                    >
                      Next
                    </button>
                  </li>
                </ul>
              </nav>
            )}
          </>
        ) : (
          <div className="text-center text-muted py-5">
            Enter a search term to find posts or users
          </div>
        )}
      </Layout>
    </>
  );
}
