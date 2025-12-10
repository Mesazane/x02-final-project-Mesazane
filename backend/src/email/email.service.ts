import { Injectable } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class EmailService {
  private isEmailConfigured: boolean;

  constructor(private mailerService: MailerService) {
    // Check if email credentials are configured
    this.isEmailConfigured = !!(process.env.MAIL_USER && process.env.MAIL_PASSWORD);
    if (!this.isEmailConfigured) {
      console.log('Email service: SMTP credentials not configured, email notifications disabled');
    }
  }

  async sendWelcomeEmail(email: string, username: string) {
    if (!this.isEmailConfigured) return;
    
    try {
      await this.mailerService.sendMail({
        to: email,
        subject: 'Welcome to Final Project!',
        html: `
          <h1>Welcome, ${username}!</h1>
          <p>Thank you for registering on our platform.</p>
          <p>Start sharing your thoughts with the world!</p>
        `,
      });
    } catch (error) {
      console.error('Failed to send welcome email:', error);
    }
  }

  async sendNotificationEmail(
    email: string,
    username: string,
    type: string,
    senderName: string,
    content?: string,
  ) {
    if (!this.isEmailConfigured) return;

    const subjects: Record<string, string> = {
      like: `${senderName} liked your post`,
      repost: `${senderName} reposted your post`,
      comment: `${senderName} commented on your post`,
      follow: `${senderName} started following you`,
      reply: `${senderName} replied to your post`,
      message: `${senderName} sent you a message`,
    };

    const messages: Record<string, string> = {
      like: `${senderName} liked your post!`,
      repost: `${senderName} reposted your post to their followers!`,
      comment: `${senderName} commented: "${content?.substring(0, 100) || '...'}"`,
      follow: `${senderName} is now following you. Check out their profile!`,
      reply: `${senderName} replied: "${content?.substring(0, 100) || '...'}"`,
      message: `${senderName} sent you a message: "${content?.substring(0, 100) || '...'}"`,
    };

    try {
      await this.mailerService.sendMail({
        to: email,
        subject: subjects[type] || 'New notification',
        html: `
          <h2>Hi ${username}!</h2>
          <p>${messages[type] || 'You have a new notification.'}</p>
          <p><a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}">View on Final Project</a></p>
        `,
      });
    } catch (error) {
      console.error('Failed to send notification email:', error);
    }
  }
}
