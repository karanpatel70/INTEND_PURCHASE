import 'dotenv/config';


export const env = {
  port: process.env.PORT || 4000,
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',

  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  mailFrom: process.env.MAIL_FROM || 'Purchase Indent System <no-reply@iitrpr.ac.in>',
  uploadDir: process.env.UPLOAD_DIR || 'uploads',   

  // Google sign-in: only emails of this domain may sign in or register. Empty client id = Google sign-in off.
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  allowedDomain: 'iitrpr.ac.in',

  cronEnabled: process.env.CRON_ENABLED !== 'false',
};

if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') throw new Error('Set JWT_SECRET in backend/.env before running in production.');
if (!process.env.JWT_SECRET) console.warn('Warning: JWT_SECRET is not set in .env. Using an unsafe development value.');