import { useState, useEffect, FormEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';
import Head from 'next/head';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface Post {
  id: string;
  content: string;
  mediaPath?: string;
  mediaType?: string;
  author: {
    username: string;
    displayName: string | null;
  };
}

export default function EditPostPage() {
  const [post, setPost] = useState<Post | null>(null);
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const { user, accessToken } = useAuth();
  const router = useRouter();
  const { id } = router.query;

  useEffect(() => {
    const fetchPost = async () => {
      if (!id) return;

      setIsLoading(true);
      setError('');

      try {
        const response = await fetch(`${API_URL}/posts/${id}`);

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error('Post not found');
          }
          throw new Error('Failed to fetch post');
        }

        const data = await response.json();
        setPost(data);
        setContent(data.content);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load post');
      } finally {
        setIsLoading(false);
      }
    };

    fetchPost();
  }, [id]);

  // Check authorization
  useEffect(() => {
    if (!isLoading && post && user && post.author.username !== user.username) {
      router.push('/');
    }
  }, [isLoading, post, user, router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!content.trim()) {
      setError('Content is required');
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch(`${API_URL}/posts/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ content }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to update post');
      }

      router.push(`/posts/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update post');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <Layout>
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </div>
          </div>
        </Layout>
      </ProtectedRoute>
    );
  }

  if (!post) {
    return (
      <ProtectedRoute>
        <Layout>
          <div className="alert alert-danger" role="alert">
            {error || 'Post not found'}
          </div>
        </Layout>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <Head>
        <title>Edit Post - Final Project</title>
      </Head>
      <Layout>
        <div className="row justify-content-center">
          <div className="col-md-8 col-lg-6">
            <div className="card">
              <div className="card-header">
                <h4 className="mb-0">Edit Post</h4>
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
                    <textarea
                      className="form-control"
                      id="content"
                      rows={5}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      required
                      disabled={isSaving}
                    />
                  </div>

                  {/* Media Preview (Read-only) */}
                  {post.mediaPath && (
                    <div className="mb-3">
                      <label className="form-label text-muted">
                        Attached Media (cannot be changed)
                      </label>
                      <div className="border rounded p-2 bg-light">
                        {post.mediaType === 'video' ? (
                          <video
                            src={`${API_URL}/uploads/${post.mediaPath}`}
                            className="img-fluid rounded"
                            style={{ maxHeight: '300px', width: 'auto' }}
                            controls
                          />
                        ) : (
                          <img
                            src={`${API_URL}/uploads/${post.mediaPath}`}
                            alt="Post media"
                            className="img-fluid rounded"
                            style={{ maxHeight: '300px', width: 'auto' }}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  <div className="d-flex gap-2">
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={isSaving}
                    >
                      {isSaving ? (
                        <>
                          <span
                            className="spinner-border spinner-border-sm me-2"
                            role="status"
                          ></span>
                          Saving...
                        </>
                      ) : (
                        'Save Changes'
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => router.back()}
                      disabled={isSaving}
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
