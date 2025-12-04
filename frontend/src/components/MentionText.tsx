import Link from 'next/link';
import { Fragment } from 'react';

interface MentionTextProps {
  content: string;
  className?: string;
}

/**
 * Renders text content with clickable @mentions
 * Mentions are converted to links to the user's profile
 */
export default function MentionText({ content, className = '' }: MentionTextProps) {
  // Split content by @mentions, keeping the mentions in the result
  const mentionRegex = /@(\w+)/g;
  const parts: { type: 'text' | 'mention'; value: string }[] = [];
  
  let lastIndex = 0;
  let match;
  
  while ((match = mentionRegex.exec(content)) !== null) {
    // Add text before the mention
    if (match.index > lastIndex) {
      parts.push({
        type: 'text',
        value: content.slice(lastIndex, match.index),
      });
    }
    
    // Add the mention
    parts.push({
      type: 'mention',
      value: match[1], // Username without @
    });
    
    lastIndex = match.index + match[0].length;
  }
  
  // Add remaining text
  if (lastIndex < content.length) {
    parts.push({
      type: 'text',
      value: content.slice(lastIndex),
    });
  }
  
  // If no mentions found, just return the text
  if (parts.length === 0) {
    return <span className={className} style={{ whiteSpace: 'pre-wrap' }}>{content}</span>;
  }
  
  return (
    <span className={className} style={{ whiteSpace: 'pre-wrap' }}>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part.type === 'mention' ? (
            <Link 
              href={`/profile/${part.value}`}
              className="text-primary text-decoration-none fw-semibold"
              onClick={(e) => e.stopPropagation()}
            >
              @{part.value}
            </Link>
          ) : (
            part.value
          )}
        </Fragment>
      ))}
    </span>
  );
}
