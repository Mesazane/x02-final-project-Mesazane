import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ReactNode } from 'react';

interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  return (
    <>
      <nav className="navbar navbar-expand-lg navbar-dark bg-primary">
        <div className="container">
          <Link href="/" className="navbar-brand">
            📝 Final Project
          </Link>
          <button
            className="navbar-toggler"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#navbarNav"
          >
            <span className="navbar-toggler-icon"></span>
          </button>
          <div className="collapse navbar-collapse" id="navbarNav">
            <ul className="navbar-nav me-auto">
              <li className="nav-item">
                <Link href="/" className="nav-link">
                  Home
                </Link>
              </li>
              <li className="nav-item">
                <Link href="/search" className="nav-link">
                  🔍 Search
                </Link>
              </li>
              {user && (
                <>
                  <li className="nav-item">
                    <Link href="/messages" className="nav-link">
                      ✉️ Messages
                    </Link>
                  </li>
                  <li className="nav-item">
                    <Link href="/notifications" className="nav-link">
                      🔔 Notifications
                    </Link>
                  </li>
                </>
              )}
            </ul>
            <ul className="navbar-nav align-items-center">
              {user ? (
                <>
                  <li className="nav-item me-2">
                    <Link 
                      href="/posts/new" 
                      className="btn btn-light btn-sm fw-bold"
                      style={{ 
                        border: '2px solid #0d6efd',
                        borderRadius: '20px',
                        padding: '6px 16px'
                      }}
                    >
                      ✏️ New Post
                    </Link>
                  </li>
                  <li className="nav-item">
                    <Link href={`/profile/${user.username}`} className="nav-link d-flex align-items-center">
                      {user.profilePicture ? (
                        <img
                          src={`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/uploads/${user.profilePicture}`}
                          alt={user.username}
                          className="rounded-circle me-2"
                          width={28}
                          height={28}
                          style={{ objectFit: 'cover' }}
                        />
                      ) : (
                        <div 
                          className="rounded-circle bg-light d-flex align-items-center justify-content-center me-2"
                          style={{ width: 28, height: 28 }}
                        >
                          <span className="text-primary fw-bold small">
                            {(user.displayName || user.username).charAt(0).toUpperCase()}
                          </span>
                        </div>
                      )}
                      {user.displayName || user.username}
                    </Link>
                  </li>
                  <li className="nav-item">
                    <button
                      className="btn btn-outline-light btn-sm"
                      onClick={handleLogout}
                    >
                      Logout
                    </button>
                  </li>
                </>
              ) : (
                <>
                  <li className="nav-item">
                    <Link href="/auth/login" className="nav-link">
                      Login
                    </Link>
                  </li>
                  <li className="nav-item">
                    <Link href="/auth/register" className="nav-link">
                      Register
                    </Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>
      </nav>
      <main className="container py-4">{children}</main>
      <footer className="bg-light py-3 mt-auto">
        <div className="container text-center text-muted">
          &copy; {new Date().getFullYear()} Final Project - PBKK
        </div>
      </footer>
    </>
  );
}
