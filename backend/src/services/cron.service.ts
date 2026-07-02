import cron from 'node-cron';
import { logger } from '../config/logger.js';
import { markOverdueInvoices, sendOverdueReminders } from '../modules/invoices/invoice.service.js';

export function startCronJobs(): void {
  cron.schedule('0 * * * *', async () => {
    try {
      const overdueCount = await markOverdueInvoices();
      if (overdueCount > 0) {
        logger.info('Marked invoices overdue', { count: overdueCount });
      }
    } catch (err) {
      logger.error('Overdue cron failed', { err });
    }
  });

  cron.schedule('0 9 * * *', async () => {
    try {
      const reminderCount = await sendOverdueReminders();
      if (reminderCount > 0) {
        logger.info('Sent overdue reminders', { count: reminderCount });
      }
    } catch (err) {
      logger.error('Reminder cron failed', { err });
    }
  });

  logger.info('Cron jobs scheduled');
}
