import { useState, useEffect, FormEvent, ChangeEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';
import Head from 'next/head';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface Post {
  id: string;
  content: string;
  author: {
    username: string;
    displayName: string | null;
    avatarPath?: string;
  };
  mediaPath?: string;
  mediaType?: 'image' | 'video' | 'gif';
}

export default function ReplyPostPage() {
  const [parentPost, setParentPost] = useState<Post | null>(null);
  const [content, setContent] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'gif' | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const { accessToken } = useAuth();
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
        setParentPost(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load post');
      } finally {
        setIsLoading(false);
      }
    };

    fetchPost();
  }, [id]);

  const handleMediaChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setMediaFile(null);
      setMediaPreview(null);
      setMediaType(null);
      return;
    }

    // Determine media type
    if (file.type.startsWith('video/')) {
      setMediaType('video');
    } else if (file.type === 'image/gif') {
      setMediaType('gif');
    } else if (file.type.startsWith('image/')) {
      setMediaType('image');
    } else {
      setError('Unsupported file type. Please upload an image, GIF, or video.');
      return;
    }

    // Validate file size (50MB for videos/GIFs, 5MB for images)
    const maxSize = file.type.startsWith('video/') || file.type === 'image/gif' ? 50 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setError(`File too large. Max size: ${file.type.startsWith('video/') || file.type === 'image/gif' ? '50MB' : '5MB'}`);
      return;
    }

    setMediaFile(file);
    setMediaPreview(URL.createObjectURL(file));
    setError('');
  };

  const removeMedia = () => {
    setMediaFile(null);
    setMediaPreview(null);
    setMediaType(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!content.trim()) {
      setError('Content is required');
      return;
    }

    setIsSaving(true);

    try {
      const formData = new FormData();
      formData.append('content', content);
      formData.append('replyToId', id as string);
      if (mediaFile) {
        formData.append('media', mediaFile);
      }

      const response = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to create reply');
      }

      router.push(`/posts/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create reply');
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

  if (!parentPost) {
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
        <title>Reply to Post - Final Project</title>
      </Head>
      <Layout>
        <div className="row justify-content-center">
          <div className="col-md-8 col-lg-6">
            {/* Parent Post */}
            <div className="card mb-3 border-secondary">
              <div className="card-body bg-light">
                <small className="text-muted">Replying to:</small>
                <div className="mt-2">
                  <div className="d-flex align-items-center mb-2">
                    {parentPost.author.avatarPath ? (
                      <img
                        src={`${API_URL}/uploads/${parentPost.author.avatarPath}`}
                        alt={parentPost.author.username}
                        className="rounded-circle me-2"
                        width={32}
                        height={32}
                        style={{ objectFit: 'cover' }}
                      />
                    ) : (
                      <div className="rounded-circle bg-primary d-flex align-items-center justify-content-center me-2" 
                           style={{ width: 32, height: 32 }}>
                        <span className="text-white small">
                          {(parentPost.author.displayName || parentPost.author.username).charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                    <div>
                      <strong className="text-primary">
                        {parentPost.author.displayName || parentPost.author.username}
                      </strong>
                      <span className="text-muted ms-2">@{parentPost.author.username}</span>
                    </div>
                  </div>
                  <p className="mb-0 mt-2" style={{ whiteSpace: 'pre-wrap' }}>
                    {parentPost.content}
                  </p>
                </div>
              </div>
            </div>

            {/* Reply Form */}
            <div className="card">
              <div className="card-header">
                <h4 className="mb-0">Write Reply</h4>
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
                      Your Reply
                    </label>
                    <textarea
                      className="form-control"
                      id="content"
                      rows={4}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Write your reply..."
                      required
                      disabled={isSaving}
                    />
                  </div>

                  <div className="mb-3">
                    <label htmlFor="media" className="form-label">
                      Add Media (Optional)
                    </label>
                    <input
                      type="file"
                      className="form-control"
                      id="media"
                      accept="image/*,video/*,.gif"
                      onChange={handleMediaChange}
                      disabled={isSaving}
                    />
                    <small className="text-muted">
                      Images (max 5MB), Videos & GIFs (max 50MB)
                    </small>
                  </div>

                  {mediaPreview && (
                    <div className="mb-3 position-relative">
                      <button
                        type="button"
                        className="btn btn-danger btn-sm position-absolute top-0 end-0 m-2"
                        onClick={removeMedia}
                        style={{ zIndex: 10 }}
                      >
                        ✕
                      </button>
                      {mediaType === 'video' ? (
                        <video
                          src={mediaPreview}
                          controls
                          className="rounded w-100"
                          style={{ maxHeight: '300px' }}
                        />
                      ) : (
                        <img
                          src={mediaPreview}
                          alt="Preview"
                          className="rounded img-fluid"
                          style={{ maxHeight: '300px' }}
                        />
                      )}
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
                          Posting...
                        </>
                      ) : (
                        'Post Reply'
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
