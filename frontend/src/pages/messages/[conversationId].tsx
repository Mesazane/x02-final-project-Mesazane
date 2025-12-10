import { useEffect } from 'react';
import { useRouter } from 'next/router';

// This page redirects to the main messages page
// The split-panel layout in /messages handles conversations inline
export default function ConversationRedirect() {
  const router = useRouter();
  const { conversationId } = router.query;

  useEffect(() => {
    if (conversationId) {
      // Redirect to main messages page - the UI will handle conversation selection
      router.replace(`/messages?conversation=${conversationId}`);
    }
  }, [conversationId, router]);

  return (
    <div className="d-flex justify-content-center align-items-center" style={{ height: '100vh' }}>
      <div className="spinner-border text-primary" role="status">
        <span className="visually-hidden">Loading...</span>
      </div>
    </div>
  );
}
