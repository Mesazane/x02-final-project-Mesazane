import { useState, useEffect, useCallback, ChangeEvent } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/contexts/AuthContext';
import Layout from '@/components/Layout';
import MentionText from '@/components/MentionText';
import Head from 'next/head';
import Image from 'next/image';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface Profile {
  username: string;
  displayName: string | null;
  bio: string | null;
  location: string | null;
  birthday: string | null;
  website: string | null;
  profilePicture: string | null;
  bannerPicture: string | null;
  createdAt: string;
  isFollowing: boolean;
  isOwnProfile: boolean;
  canChangeUsername?: boolean;
  daysUntilUsernameChange?: number;
  _count: {
    posts: number;
    followers: number;
    following: number;
  };
}

interface Post {
  id: string;
  content: string;
  mediaPath?: string;
  mediaType?: string;
  replyToId?: string;
  createdAt: string;
  replyTo?: {
    id: string;
    content: string;
    author: { username: string; displayName: string | null; };
  };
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

type TabType = 'posts' | 'replies' | 'media' | 'reposts' | 'followers' | 'following';

export default function ProfilePage() {
  const router = useRouter();
  const { username } = router.query;
  const { user, accessToken, updateUser, refreshAuth } = useAuth();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('posts');
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    displayName: '',
    bio: '',
    location: '',
    birthday: '',
    website: '',
    newUsername: '',
  });
  const [uploadingImage, setUploadingImage] = useState<'avatar' | 'banner' | null>(null);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  // Image preview states
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);

  const fetchProfile = useCallback(async () => {
    if (!username) return;

    setIsLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      const response = await fetch(`${API_URL}/users/${username}`, { headers });

      if (!response.ok) {
        throw new Error('Failed to fetch profile');
      }

      const data = await response.json();
      setProfile(data);
      setEditForm({
        displayName: data.displayName || '',
        bio: data.bio || '',
        location: data.location || '',
        birthday: data.birthday ? data.birthday.split('T')[0] : '',
        website: data.website || '',
        newUsername: '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  }, [username, accessToken]);

  const fetchTabContent = useCallback(async (tab: TabType) => {
    if (!username || tab === 'followers' || tab === 'following') return;

    try {
      const headers: Record<string, string> = {};
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      let endpoint = `${API_URL}/posts/user/${username}`;
      if (tab === 'replies') endpoint += '/replies';
      else if (tab === 'media') endpoint += '/media';
      else if (tab === 'reposts') endpoint += '/reposts';

      const response = await fetch(endpoint, { headers });

      if (!response.ok) {
        throw new Error('Failed to fetch content');
      }

      const data = await response.json();
      setPosts(data.posts || []);
    } catch (err) {
      console.error(err);
    }
  }, [username, accessToken]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (username) {
      fetchTabContent(activeTab);
    }
  }, [activeTab, username, fetchTabContent]);

  // Check username availability with debounce
  useEffect(() => {
    if (!editForm.newUsername || editForm.newUsername === profile?.username) {
      setUsernameAvailable(null);
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingUsername(true);
      try {
        const response = await fetch(`${API_URL}/users/check-username/${editForm.newUsername}`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });
        const data = await response.json();
        setUsernameAvailable(data.available);
      } catch {
        setUsernameAvailable(null);
      } finally {
        setCheckingUsername(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [editForm.newUsername, profile?.username, accessToken]);

  const handleFollow = async (retryCount: number = 0) => {
    if (!profile || !user) {
      console.log('Cannot follow: profile or user is null');
      return;
    }

    // Get the latest access token (in case it was refreshed)
    const currentToken = retryCount > 0 ? localStorage.getItem('accessToken') : accessToken;

    console.log('Attempting to follow/unfollow:', profile.username, 'isFollowing:', profile.isFollowing);

    try {
      const response = await fetch(`${API_URL}/users/${profile.username}/follow`, {
        method: profile.isFollowing ? 'DELETE' : 'POST',
        headers: {
          Authorization: `Bearer ${currentToken}`,
        },
      });

      if (response.status === 401 && retryCount === 0) {
        // Token might be expired, try refreshing
        console.log('Token expired, attempting refresh...');
        const refreshed = await refreshAuth();
        if (refreshed) {
          // Retry with new token
          return handleFollow(1);
        } else {
          throw new Error('Session expired. Please log in again.');
        }
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Follow error response:', errorData);
        throw new Error(errorData.message || 'Failed to follow/unfollow');
      }

      console.log('Follow/unfollow successful');
      setProfile({
        ...profile,
        isFollowing: !profile.isFollowing,
        _count: {
          ...profile._count,
          followers: profile._count.followers + (profile.isFollowing ? -1 : 1),
        },
      });
    } catch (err) {
      console.error('Follow error:', err);
      alert(err instanceof Error ? err.message : 'Failed to follow/unfollow');
    }
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      const updateData: Record<string, string> = {};
      
      // Only include non-empty values
      if (editForm.displayName) updateData.displayName = editForm.displayName;
      if (editForm.bio) updateData.bio = editForm.bio;
      if (editForm.location) updateData.location = editForm.location;
      if (editForm.website) updateData.website = editForm.website;
      
      if (editForm.birthday) {
        updateData.birthday = new Date(editForm.birthday).toISOString();
      }

      // Upload avatar if selected
      if (avatarFile) {
        setUploadingImage('avatar');
        const avatarPath = await uploadImage(avatarFile, 'avatar');
        if (avatarPath) {
          updateData.profilePicture = avatarPath;
        }
      }

      // Upload banner if selected
      if (bannerFile) {
        setUploadingImage('banner');
        const bannerPath = await uploadImage(bannerFile, 'banner');
        if (bannerPath) {
          updateData.bannerPicture = bannerPath;
        }
      }

      setUploadingImage(null);

      const response = await fetch(`${API_URL}/users/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(updateData),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Profile update error:', errorData);
        throw new Error(errorData.message || 'Failed to update profile');
      }

      const data = await response.json();
      setProfile({ ...profile!, ...data });
      
      // Update auth context user if this is their own profile
      if (profile?.isOwnProfile) {
        updateUser({
          displayName: data.displayName || user?.displayName,
          profilePicture: data.profilePicture || user?.profilePicture,
        });
      }
      
      // Clear previews
      clearImagePreview('avatar');
      clearImagePreview('banner');
      
      setShowEditModal(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setIsSaving(false);
      setUploadingImage(null);
    }
  };

  const handleUsernameChange = async () => {
    if (!editForm.newUsername || !usernameAvailable) return;

    setIsSaving(true);
    try {
      const response = await fetch(`${API_URL}/users/username`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ username: editForm.newUsername }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to change username');
      }

      alert('Username changed successfully! Redirecting...');
      window.location.href = `/profile/${editForm.newUsername}`;
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to change username');
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>, type: 'avatar' | 'banner') => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Create preview URL
    const previewUrl = URL.createObjectURL(file);
    
    if (type === 'avatar') {
      setAvatarPreview(previewUrl);
      setAvatarFile(file);
    } else {
      setBannerPreview(previewUrl);
      setBannerFile(file);
    }
  };

  const clearImagePreview = (type: 'avatar' | 'banner') => {
    if (type === 'avatar') {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      setAvatarPreview(null);
      setAvatarFile(null);
    } else {
      if (bannerPreview) URL.revokeObjectURL(bannerPreview);
      setBannerPreview(null);
      setBannerFile(null);
    }
  };

  const uploadImage = async (file: File, type: 'avatar' | 'banner'): Promise<string | null> => {
    try {
      const formData = new FormData();
      formData.append('file', file);

      const uploadResponse = await fetch(`${API_URL}/upload/media`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: formData,
      });

      if (!uploadResponse.ok) {
        const errorData = await uploadResponse.json().catch(() => ({}));
        console.error(`Upload ${type} error:`, errorData);
        throw new Error(errorData.message || 'Failed to upload image');
      }

      const uploadData = await uploadResponse.json();
      console.log('Upload response:', uploadData);
      return uploadData.mediaPath || uploadData.path || uploadData.filename;
    } catch (err) {
      console.error(`Failed to upload ${type}:`, err);
      throw err; // Re-throw to propagate to handleSaveProfile
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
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

  if (error || !profile) {
    return (
      <Layout>
        <div className="alert alert-danger">{error || 'Profile not found'}</div>
      </Layout>
    );
  }

  return (
    <>
      <Head>
        <title>{profile.displayName || profile.username} - Profile</title>
      </Head>
      <Layout>
        <div className="profile-container">
          {/* Banner */}
          <div
            className="profile-banner position-relative bg-primary"
            style={{
              height: '200px',
              backgroundImage: profile.bannerPicture
                ? `url(${API_URL}/uploads/${profile.bannerPicture})`
                : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
          </div>

          {/* Profile Header */}
          <div className="card border-0" style={{ marginTop: '-50px' }}>
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-start">
                <div className="d-flex align-items-end gap-3" style={{ marginTop: '-60px' }}>
                  {/* Avatar */}
                  <div className="position-relative">
                    <div
                      className="rounded-circle border border-4 border-white bg-secondary"
                      style={{
                        width: '120px',
                        height: '120px',
                        overflow: 'hidden',
                      }}
                    >
                      {profile.profilePicture ? (
                        <Image
                          src={`${API_URL}/uploads/${profile.profilePicture}`}
                          alt={profile.username}
                          width={120}
                          height={120}
                          className="rounded-circle"
                          style={{ objectFit: 'cover' }}
                        />
                      ) : (
                        <div className="w-100 h-100 d-flex align-items-center justify-content-center text-white fs-1">
                          {(profile.displayName || profile.username)[0].toUpperCase()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 d-flex gap-2">
                  {profile.isOwnProfile ? (
                    <button
                      className="btn btn-outline-primary"
                      onClick={() => setShowEditModal(true)}
                    >
                      Edit Profile
                    </button>
                  ) : user ? (
                    <>
                      <Link
                        href={`/messages?user=${profile.username}`}
                        className="btn btn-outline-primary"
                      >
                        <i className="bi bi-envelope me-1"></i> Message
                      </Link>
                      <button
                        className={`btn ${profile.isFollowing ? 'btn-outline-danger' : 'btn-primary'}`}
                        onClick={() => handleFollow()}
                      >
                        {profile.isFollowing ? 'Unfollow' : 'Follow'}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              {/* Profile Info */}
                <div className="mt-3">
                  <h4 className="mb-0">{profile.displayName || profile.username}</h4>
                  <p className="text-muted">@{profile.username}</p>
                  {profile.bio && <p className="mt-2">{profile.bio}</p>}
                  <div className="d-flex flex-wrap gap-3 text-muted small">
                    {profile.location && <span>📍 {profile.location}</span>}
                    {profile.website && (
                      <a href={profile.website} target="_blank" rel="noopener noreferrer">
                        🔗 {profile.website}
                      </a>
                    )}
                    {profile.birthday && (
                      <span>🎂 {new Date(profile.birthday).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</span>
                    )}
                    <span>📅 Joined {formatDate(profile.createdAt)}</span>
                  </div>
                  <div className="d-flex gap-3 mt-3">
                    <button
                      className="btn btn-link p-0 text-decoration-none"
                      onClick={() => setActiveTab('following')}
                    >
                      <strong>{profile._count.following}</strong>{' '}
                      <span className="text-muted">Following</span>
                    </button>
                    <button
                      className="btn btn-link p-0 text-decoration-none"
                      onClick={() => setActiveTab('followers')}
                    >
                      <strong>{profile._count.followers}</strong>{' '}
                      <span className="text-muted">Followers</span>
                    </button>
                  </div>
                </div>
            </div>
          </div>

          {/* Tabs */}
          <ul className="nav nav-tabs mt-3">
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'posts' ? 'active' : ''}`}
                onClick={() => setActiveTab('posts')}
              >
                Posts
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'replies' ? 'active' : ''}`}
                onClick={() => setActiveTab('replies')}
              >
                Replies
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'media' ? 'active' : ''}`}
                onClick={() => setActiveTab('media')}
              >
                Media
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'reposts' ? 'active' : ''}`}
                onClick={() => setActiveTab('reposts')}
              >
                Reposts
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'followers' ? 'active' : ''}`}
                onClick={() => setActiveTab('followers')}
              >
                Followers
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${activeTab === 'following' ? 'active' : ''}`}
                onClick={() => setActiveTab('following')}
              >
                Following
              </button>
            </li>
          </ul>

          {/* Tab Content */}
          <div className="mt-3">
            {(activeTab === 'posts' || activeTab === 'replies' || activeTab === 'media' || activeTab === 'reposts') && (
              <div className="row">
                {posts.length === 0 ? (
                  <div className="col-12">
                    <div className="alert alert-info">
                      {activeTab === 'posts' && 'No posts yet.'}
                      {activeTab === 'replies' && 'No replies yet.'}
                      {activeTab === 'media' && 'No media posts yet.'}
                      {activeTab === 'reposts' && 'No reposts yet.'}
                    </div>
                  </div>
                ) : (
                  posts.map((post) => (
                    <div key={post.id} className="col-12 mb-3">
                      <div className="card">
                        <div className="card-body">
                          {activeTab === 'reposts' && (
                            <div className="text-muted small mb-2">🔄 Reposted</div>
                          )}
                          {post.replyToId && (
                            <div className="text-muted small mb-2">↩️ Replying to a post</div>
                          )}
                          <p><MentionText content={post.content} /></p>
                          {post.mediaPath && (
                            <div className="mb-2">
                              {post.mediaPath.match(/\.(mp4|webm|mov)$/i) ? (
                                <video
                                  src={`${API_URL}/uploads/${post.mediaPath}`}
                                  controls
                                  className="img-fluid rounded"
                                  style={{ maxHeight: '300px' }}
                                />
                              ) : (
                                <Image
                                  src={`${API_URL}/uploads/${post.mediaPath}`}
                                  alt="Media"
                                  width={400}
                                  height={300}
                                  className="img-fluid rounded"
                                  style={{ objectFit: 'cover' }}
                                />
                              )}
                            </div>
                          )}
                          <div className="d-flex gap-3 text-muted small">
                            <span>💬 {(post._count?.comments || 0) + (post._count?.replies || 0)}</span>
                            <span>🔄 {post._count?.reposts || 0}</span>
                            <span>❤️ {post._count?.likes || 0}</span>
                          </div>
                          <Link href={`/posts/${post.id}`} className="stretched-link" />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'followers' && (
              <FollowList type="followers" username={profile.username} accessToken={accessToken} />
            )}

            {activeTab === 'following' && (
              <FollowList type="following" username={profile.username} accessToken={accessToken} />
            )}
          </div>
        </div>

        {/* Edit Profile Modal */}
        {showEditModal && (
          <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <div className="modal-dialog modal-lg">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Edit Profile</h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowEditModal(false)}
                  />
                </div>
                <div className="modal-body">
                  {/* Banner Preview */}
                  <div className="mb-4">
                    <h6 className="text-muted mb-2">Banner</h6>
                    <div 
                      className="position-relative rounded overflow-hidden bg-secondary"
                      style={{ height: '120px' }}
                    >
                      {(bannerPreview || profile?.bannerPicture) && (
                        <Image
                          src={bannerPreview || `${API_URL}/uploads/${profile?.bannerPicture}`}
                          alt="Banner preview"
                          fill
                          style={{ objectFit: 'cover' }}
                        />
                      )}
                      <div className="position-absolute top-50 start-50 translate-middle d-flex gap-2">
                        <label className="btn btn-sm btn-light">
                          📷 {bannerPreview ? 'Change' : 'Select'}
                          <input
                            type="file"
                            accept="image/*"
                            className="d-none"
                            onChange={(e) => handleImageSelect(e, 'banner')}
                          />
                        </label>
                        {bannerPreview && (
                          <button 
                            type="button" 
                            className="btn btn-sm btn-danger"
                            onClick={() => clearImagePreview('banner')}
                          >
                            ✕ Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Avatar Preview */}
                  <div className="mb-4">
                    <h6 className="text-muted mb-2">Profile Picture</h6>
                    <div className="d-flex align-items-center gap-3">
                      <div 
                        className="position-relative rounded-circle overflow-hidden bg-secondary"
                        style={{ width: '80px', height: '80px' }}
                      >
                        {(avatarPreview || profile?.profilePicture) ? (
                          <Image
                            src={avatarPreview || `${API_URL}/uploads/${profile?.profilePicture}`}
                            alt="Avatar preview"
                            fill
                            style={{ objectFit: 'cover' }}
                          />
                        ) : (
                          <div className="w-100 h-100 d-flex align-items-center justify-content-center text-white fs-3">
                            {(profile?.displayName || profile?.username || '?')[0].toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="d-flex gap-2">
                        <label className="btn btn-outline-secondary btn-sm">
                          📷 {avatarPreview ? 'Change' : 'Select Photo'}
                          <input
                            type="file"
                            accept="image/*"
                            className="d-none"
                            onChange={(e) => handleImageSelect(e, 'avatar')}
                          />
                        </label>
                        {avatarPreview && (
                          <button 
                            type="button" 
                            className="btn btn-outline-danger btn-sm"
                            onClick={() => clearImagePreview('avatar')}
                          >
                            ✕ Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <hr />

                  <div className="row">
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Display Name</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editForm.displayName}
                        onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })}
                      />
                    </div>

                    <div className="col-md-6 mb-3">
                      <label className="form-label">Location</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g., New York, USA"
                        value={editForm.location}
                        onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                      />
                    </div>

                    <div className="col-12 mb-3">
                      <label className="form-label">Bio</label>
                      <textarea
                        className="form-control"
                        rows={3}
                        maxLength={160}
                        value={editForm.bio}
                        onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                      />
                      <div className="form-text">{editForm.bio.length}/160</div>
                    </div>

                    <div className="col-md-6 mb-3">
                      <label className="form-label">Website</label>
                      <input
                        type="url"
                        className="form-control"
                        placeholder="https://example.com"
                        value={editForm.website}
                        onChange={(e) => setEditForm({ ...editForm, website: e.target.value })}
                      />
                    </div>

                    <div className="col-md-6 mb-3">
                      <label className="form-label">Birthday</label>
                      <input
                        type="date"
                        className="form-control"
                        value={editForm.birthday}
                        onChange={(e) => setEditForm({ ...editForm, birthday: e.target.value })}
                      />
                    </div>
                  </div>

                  <hr className="my-4" />

                  <div className="mb-3">
                    <h6 className="text-muted">Change Username</h6>
                    {profile?.canChangeUsername === false && profile?.daysUntilUsernameChange ? (
                      <div className="alert alert-warning">
                        ⚠️ You can change your username in {profile.daysUntilUsernameChange} days.
                        <br />
                        <small>Usernames can only be changed once every 30 days.</small>
                      </div>
                    ) : (
                      <>
                        <div className="input-group">
                          <span className="input-group-text">@</span>
                          <input
                            type="text"
                            className={`form-control ${
                              editForm.newUsername
                                ? usernameAvailable === true
                                  ? 'is-valid'
                                  : usernameAvailable === false
                                  ? 'is-invalid'
                                  : ''
                                : ''
                            }`}
                            placeholder={profile?.username}
                            value={editForm.newUsername}
                            onChange={(e) =>
                              setEditForm({ ...editForm, newUsername: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })
                            }
                          />
                          <button
                            className="btn btn-outline-primary"
                            onClick={handleUsernameChange}
                            disabled={!usernameAvailable || isSaving || checkingUsername}
                          >
                            {isSaving ? 'Changing...' : 'Change'}
                          </button>
                        </div>
                        {checkingUsername && (
                          <div className="form-text">Checking availability...</div>
                        )}
                        {editForm.newUsername && !checkingUsername && usernameAvailable === true && (
                          <div className="valid-feedback d-block">Username is available!</div>
                        )}
                        {editForm.newUsername && !checkingUsername && usernameAvailable === false && (
                          <div className="invalid-feedback d-block">Username is already taken.</div>
                        )}
                        <div className="form-text mt-2">
                          ⚠️ Warning: Changing your username will affect your profile URL. You can only change it once every 30 days.
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowEditModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSaveProfile}
                    disabled={isSaving}
                  >
                    {isSaving ? 'Saving...' : 'Save Changes'}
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

interface FollowListProps {
  type: 'followers' | 'following';
  username: string;
  accessToken: string | null;
}

function FollowList({ type, username, accessToken }: FollowListProps) {
  const [users, setUsers] = useState<Array<{
    username: string;
    displayName: string | null;
    bio: string | null;
    profilePicture: string | null;
  }>>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const headers: Record<string, string> = {};
        if (accessToken) {
          headers['Authorization'] = `Bearer ${accessToken}`;
        }

        const response = await fetch(`${API_URL}/users/${username}/${type}`, { headers });
        const data = await response.json();
        setUsers(data.users || []);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUsers();
  }, [type, username, accessToken]);

  if (isLoading) {
    return <div className="text-center py-3">Loading...</div>;
  }

  if (users.length === 0) {
    return <div className="alert alert-info">No {type} yet.</div>;
  }

  return (
    <div className="list-group">
      {users.map((u) => (
        <Link
          key={u.username}
          href={`/profile/${u.username}`}
          className="list-group-item list-group-item-action d-flex align-items-center gap-3"
        >
          <div
            className="rounded-circle bg-secondary d-flex align-items-center justify-content-center text-white"
            style={{ width: '50px', height: '50px' }}
          >
            {u.profilePicture ? (
              <Image
                src={`${API_URL}/uploads/${u.profilePicture}`}
                alt={u.username}
                width={50}
                height={50}
                className="rounded-circle"
                style={{ objectFit: 'cover' }}
              />
            ) : (
              (u.displayName || u.username)[0].toUpperCase()
            )}
          </div>
          <div>
            <strong>{u.displayName || u.username}</strong>
            <div className="text-muted small">@{u.username}</div>
            {u.bio && <div className="small">{u.bio}</div>}
          </div>
        </Link>
      ))}
    </div>
  );
}
