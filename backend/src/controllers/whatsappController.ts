import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  isWhatsAppConfigured,
  getWhatsAppConfigPublic,
  sendWhatsAppMessage,
  retryWhatsAppMessage,
  handleWhatsAppWebhook
} from '../services/whatsappCloudService';
import { syncMasterExcelSnapshot } from '../services/excelService';

const prisma = new PrismaClient();

export async function webhookVerify(req: Request, res: Response) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const expectedToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'pjn_leadflow_verify_token_2026';

  if (mode === 'subscribe' && token === expectedToken) {
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ error: 'Verification failed: token mismatch' });
}

export async function webhookReceive(req: Request, res: Response) {
  try {
    await handleWhatsAppWebhook(req.body);
    // Trigger background snapshot update if lead records were updated
    syncMasterExcelSnapshot().catch(() => {});
    return res.status(200).send('EVENT_RECEIVED');
  } catch (err: any) {
    console.error('Webhook error:', err);
    return res.status(500).json({ error: err.message });
  }
}

export async function getConfigStatus(_req: Request, res: Response) {
  return res.json(getWhatsAppConfigPublic());
}

export async function sendManualMessage(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const { leadId, templateContent, templateName, customMessage } = req.body;

    const lead = await prisma.lead.findFirst({
      where: { id: leadId, userId }
    });

    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    const settings = await prisma.settings.findUnique({ where: { userId } });
    const companySignature = settings?.companySignature || '— PJN Technologies';

    const result = await sendWhatsAppMessage({
      lead,
      templateContent: customMessage || templateContent,
      templateName,
      userId,
      companySignature
    });

    // Background sync Excel snapshot
    syncMasterExcelSnapshot().catch(() => {});

    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function retryMessage(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const { messageId } = req.params;

    const result = await retryWhatsAppMessage(messageId, userId);
    syncMasterExcelSnapshot().catch(() => {});
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function getMessageHistory(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const { leadId } = req.params;

    const messages = await prisma.whatsAppMessage.findMany({
      where: { leadId, userId },
      orderBy: { createdAt: 'desc' }
    });

    return res.json({ messages });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}
