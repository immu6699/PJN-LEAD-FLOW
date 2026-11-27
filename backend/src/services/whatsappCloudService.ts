import { PrismaClient, Lead } from '@prisma/client';
import { renderMessageTemplate, buildWhatsAppUrl } from './templateEngine';

const prisma = new PrismaClient();

export interface WhatsAppSendResult {
  success: boolean;
  status: 'SENT' | 'DELIVERED' | 'FAILED' | 'OPTED_OUT' | 'MANUAL_SEND_REQUIRED';
  providerMessageId?: string;
  clickToChatUrl?: string;
  error?: string;
  messageRecordId?: string;
}

export function isWhatsAppConfigured(): boolean {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  return Boolean(token && phoneId && token.length > 10 && phoneId.length > 3);
}

export function getWhatsAppConfigPublic() {
  return {
    isConfigured: isWhatsAppConfigured(),
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ? '***' + process.env.WHATSAPP_PHONE_NUMBER_ID.slice(-4) : null,
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ? '***' + process.env.WHATSAPP_BUSINESS_ACCOUNT_ID.slice(-4) : null,
    templateName: process.env.WHATSAPP_TEMPLATE_NAME || 'pjn_lead_intro'
  };
}

export async function sendWhatsAppMessage(params: {
  lead: Lead;
  templateContent?: string;
  templateName?: string;
  userId: string;
  companySignature?: string;
}): Promise<WhatsAppSendResult> {
  const { lead, templateContent, templateName, userId, companySignature } = params;

  // 1. Recipient Phone Validation
  const recipientPhone = lead.normalizedWhatsApp || lead.normalizedPhone;
  if (!recipientPhone) {
    return {
      success: false,
      status: 'FAILED',
      error: 'Lead has no valid phone or WhatsApp number'
    };
  }

  // 2. Consent Verification
  if (!lead.consentGiven) {
    return {
      success: false,
      status: 'OPTED_OUT',
      error: 'Communication consent not provided for this lead. Explicit recipient consent is required by Meta policy.'
    };
  }

  // 3. Render Message with Dynamic Variables
  const finalMessage = templateContent
    ? renderMessageTemplate(templateContent, {
        business_name: lead.businessName,
        businessName: lead.businessName,
        contact_person: lead.contactPerson || '',
        contactPerson: lead.contactPerson || '',
        category: lead.category || 'Business',
        city: lead.city || '',
        state: lead.state || '',
        country: lead.country || '',
        phone: lead.phone || '',
        website: lead.website || '',
        email: lead.email || '',
        company_name: 'PJN Technologies',
        companyName: 'PJN Technologies',
        company_website: 'https://pjntech.com/',
        companyWebsite: 'https://pjntech.com/',
        company_signature: companySignature || '— PJN Technologies'
      })
    : `Hello ${lead.businessName},\n\nGreetings from PJN Technologies!\n\nWe provide professional website development, software development, CRM solutions, and business automation services.\n\nWe would love to understand your business requirements and explore how our solutions can support your business growth.\n\nVisit our website: https://pjntech.com/\n\nThank you,\nPJN Technologies`;

  // 4. Idempotency Check: Prevent duplicate messages sent within 10 minutes
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
  const recentMessage = await prisma.whatsAppMessage.findFirst({
    where: {
      leadId: lead.id,
      status: { in: ['SENT', 'DELIVERED', 'QUEUED'] },
      createdAt: { gte: tenMinutesAgo }
    }
  });

  if (recentMessage) {
    return {
      success: true,
      status: recentMessage.status as any,
      providerMessageId: recentMessage.providerMessageId || undefined,
      messageRecordId: recentMessage.id,
      error: 'Message already sent recently (idempotency prevented duplicate send)'
    };
  }

  // 5. Official WhatsApp Business Cloud API Sending
  if (isWhatsAppConfigured()) {
    const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
    const version = process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0';
    const apiUrl = `https://graph.facebook.com/${version}/${phoneId}/messages`;

    // Create queued record in DB
    const messageRecord = await prisma.whatsAppMessage.create({
      data: {
        leadId: lead.id,
        userId,
        recipientPhone,
        templateName: templateName || process.env.WHATSAPP_TEMPLATE_NAME || 'pjn_lead_intro',
        messageContent: finalMessage,
        status: 'QUEUED',
        attemptCount: 1
      }
    });

    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: recipientPhone,
          type: 'text',
          text: {
            preview_url: false,
            body: finalMessage
          }
        })
      });

      const data = (await response.json()) as any;

      if (!response.ok || data.error) {
        const errorMsg = data.error?.message || `API error ${response.status}`;
        await prisma.whatsAppMessage.update({
          where: { id: messageRecord.id },
          data: {
            status: 'FAILED',
            failureReason: errorMsg
          }
        });

        await prisma.lead.update({
          where: { id: lead.id },
          data: {
            messageStatus: 'FAILED',
            messageFailureReason: errorMsg,
            messageAttempts: { increment: 1 }
          }
        });

        return {
          success: false,
          status: 'FAILED',
          error: errorMsg,
          messageRecordId: messageRecord.id
        };
      }

      const providerMessageId = data.messages?.[0]?.id || `wamid_${Date.now()}`;

      await prisma.whatsAppMessage.update({
        where: { id: messageRecord.id },
        data: {
          status: 'SENT',
          providerMessageId,
          sentAt: new Date()
        }
      });

      await prisma.lead.update({
        where: { id: lead.id },
        data: {
          messageStatus: 'SENT',
          messageSentAt: new Date(),
          messageId: providerMessageId,
          messageAttempts: { increment: 1 },
          contactedAt: new Date(),
          status: lead.status === 'PENDING' ? 'CONTACTED' : lead.status
        }
      });

      await prisma.contactHistory.create({
        data: {
          leadId: lead.id,
          userId,
          action: 'WHATSAPP_MESSAGE_SENT',
          templateUsed: templateName || 'Official WhatsApp Cloud API',
          notes: `Sent via official WhatsApp API. Provider ID: ${providerMessageId}`
        }
      });

      return {
        success: true,
        status: 'SENT',
        providerMessageId,
        messageRecordId: messageRecord.id
      };
    } catch (apiError: any) {
      await prisma.whatsAppMessage.update({
        where: { id: messageRecord.id },
        data: {
          status: 'FAILED',
          failureReason: apiError.message || 'Network error reaching WhatsApp API'
        }
      });

      await prisma.lead.update({
        where: { id: lead.id },
        data: {
          messageStatus: 'FAILED',
          messageFailureReason: apiError.message,
          messageAttempts: { increment: 1 }
        }
      });

      return {
        success: false,
        status: 'FAILED',
        error: apiError.message,
        messageRecordId: messageRecord.id
      };
    }
  }

  // 6. Manual Fallback: Click-to-Chat URL (when official credentials are not set)
  const clickToChatUrl = buildWhatsAppUrl(recipientPhone, finalMessage);

  const messageRecord = await prisma.whatsAppMessage.create({
    data: {
      leadId: lead.id,
      userId,
      recipientPhone,
      templateName: templateName || 'Manual Click-to-Chat Fallback',
      messageContent: finalMessage,
      status: 'MANUAL_SEND_REQUIRED',
      attemptCount: 1
    }
  });

  await prisma.lead.update({
    where: { id: lead.id },
    data: {
      messageStatus: 'MANUAL_SEND_REQUIRED',
      messageAttempts: { increment: 1 }
    }
  });

  await prisma.contactHistory.create({
    data: {
      leadId: lead.id,
      userId,
      action: 'WHATSAPP_MANUAL_REQUIRED',
      templateUsed: templateName || 'Manual Click-to-Chat Fallback',
      notes: 'Official API credentials not configured; generated Click-to-Chat link for manual dispatch.'
    }
  });

  return {
    success: true,
    status: 'MANUAL_SEND_REQUIRED',
    clickToChatUrl,
    messageRecordId: messageRecord.id
  };
}

export async function retryWhatsAppMessage(messageId: string, userId: string): Promise<WhatsAppSendResult> {
  const messageRecord = await prisma.whatsAppMessage.findFirst({
    where: { id: messageId, userId },
    include: { lead: true }
  });

  if (!messageRecord || !messageRecord.lead) {
    return { success: false, status: 'FAILED', error: 'Message record or associated lead not found' };
  }

  if (messageRecord.status === 'OPTED_OUT' || !messageRecord.lead.consentGiven) {
    return { success: false, status: 'OPTED_OUT', error: 'Cannot retry messaging recipient without consent' };
  }

  if (messageRecord.attemptCount >= 5) {
    return { success: false, status: 'FAILED', error: 'Maximum retry limit (5) reached for this message' };
  }

  return sendWhatsAppMessage({
    lead: messageRecord.lead,
    templateContent: messageRecord.messageContent,
    templateName: messageRecord.templateName || undefined,
    userId
  });
}

export async function handleWhatsAppWebhook(payload: any) {
  try {
    const entry = payload?.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const statuses = value?.statuses;

    if (!statuses || !Array.isArray(statuses) || statuses.length === 0) {
      return { handled: false, message: 'No status updates in payload' };
    }

    for (const item of statuses) {
      const providerId = item.id;
      const metaStatus = item.status?.toUpperCase(); // SENT, DELIVERED, READ, FAILED
      const timestamp = item.timestamp ? new Date(parseInt(item.timestamp, 10) * 1000) : new Date();

      const existingMessage = await prisma.whatsAppMessage.findFirst({
        where: { providerMessageId: providerId }
      });

      if (existingMessage) {
        const updateData: any = {
          status: metaStatus
        };

        if (metaStatus === 'DELIVERED') {
          updateData.deliveredAt = timestamp;
        } else if (metaStatus === 'READ') {
          updateData.readAt = timestamp;
        } else if (metaStatus === 'FAILED') {
          updateData.failureReason = item.errors?.[0]?.title || 'Delivery failed';
        }

        await prisma.whatsAppMessage.update({
          where: { id: existingMessage.id },
          data: updateData
        });

        // Also sync lead status
        const leadUpdateData: any = {
          messageStatus: metaStatus
        };
        if (metaStatus === 'DELIVERED') leadUpdateData.messageDeliveredAt = timestamp;
        if (metaStatus === 'READ') leadUpdateData.messageReadAt = timestamp;
        if (metaStatus === 'FAILED') leadUpdateData.messageFailureReason = updateData.failureReason;

        await prisma.lead.update({
          where: { id: existingMessage.leadId },
          data: leadUpdateData
        });
      }
    }

    return { handled: true };
  } catch (err: any) {
    console.error('Webhook processing error:', err);
    return { handled: false, error: err.message };
  }
}
