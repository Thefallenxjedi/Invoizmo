import nodemailer from 'nodemailer';
import { env, isEmailEnabled } from '../config/env.js';
import { logger } from '../config/logger.js';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  if (!isEmailEnabled || !env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.EMAIL_FROM) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 465,
      secure: (env.SMTP_PORT ?? 465) === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

export async function sendEmail(options: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: { filename: string; content: Buffer }[];
}): Promise<void> {
  const transport = getTransporter();
  if (!transport) {
    logger.warn('Email not configured — skipping send', { to: options.to, subject: options.subject });
    return;
  }

  try {
    await transport.sendMail({
      from: env.EMAIL_FROM,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html ?? options.text,
      attachments: options.attachments,
    });
  } catch (err) {
    logger.warn('Email send failed — skipping', { to: options.to, subject: options.subject, err });
  }
}

export async function sendInvoiceEmail(options: {
  to: string;
  clientName: string;
  invoiceNumber: string;
  totalCents: number;
  currency: string;
  pdfBuffer: Buffer;
}): Promise<void> {
  const amount = (options.totalCents / 100).toFixed(2);
  await sendEmail({
    to: options.to,
    subject: `Invoice ${options.invoiceNumber}`,
    text: `Hello ${options.clientName},\n\nPlease find attached invoice ${options.invoiceNumber} for ${options.currency.toUpperCase()} ${amount}.\n\nThank you.`,
    html: `<p>Hello ${options.clientName},</p><p>Please find attached invoice <strong>${options.invoiceNumber}</strong> for <strong>${options.currency.toUpperCase()} ${amount}</strong>.</p><p>Thank you.</p>`,
    attachments: [
      {
        filename: `${options.invoiceNumber}.pdf`,
        content: options.pdfBuffer,
      },
    ],
  });
}

export async function sendOverdueReminderEmail(options: {
  to: string;
  clientName: string;
  invoiceNumber: string;
  dueDate: Date;
  totalCents: number;
  currency: string;
}): Promise<void> {
  const amount = (options.totalCents / 100).toFixed(2);
  await sendEmail({
    to: options.to,
    subject: `Reminder: Invoice ${options.invoiceNumber} is overdue`,
    text: `Hello ${options.clientName},\n\nInvoice ${options.invoiceNumber} was due on ${options.dueDate.toISOString().split('T')[0]}. Amount due: ${options.currency.toUpperCase()} ${amount}.\n\nPlease arrange payment at your earliest convenience.`,
  });
}
