import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import { normalizeAndValidatePhone } from '../services/phoneNormalizer';
import { sendWhatsAppMessage } from '../services/whatsappCloudService';
import { syncMasterExcelSnapshot } from '../services/excelService';

const prisma = new PrismaClient();

export async function getLeads(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const {
      search,
      category,
      country,
      city,
      status,
      messageStatus,
      source,
      minRating,
      hasPhone,
      startDate,
      endDate,
      todayOnly,
      page = '1',
      limit = '25',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const where: any = { userId };

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { businessName: { contains: q } },
        { contactPerson: { contains: q } },
        { phone: { contains: q } },
        { normalizedPhone: { contains: q } },
        { email: { contains: q } },
        { category: { contains: q } },
        { city: { contains: q } },
        { address: { contains: q } },
        { source: { contains: q } }
      ];
    }

    if (category && String(category) !== 'ALL') {
      where.category = String(category);
    }

    if (country && String(country) !== 'ALL') {
      where.country = String(country);
    }

    if (city && String(city) !== 'ALL') {
      where.city = String(city);
    }

    if (status && String(status) !== 'ALL') {
      where.status = String(status);
    }

    if (messageStatus && String(messageStatus) !== 'ALL') {
      where.messageStatus = String(messageStatus);
    }

    if (source && String(source) !== 'ALL') {
      where.source = String(source);
    }

    if (todayOnly === 'true') {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);
      where.createdAt = { gte: startOfDay, lte: endOfDay };
    } else if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(String(startDate));
      if (endDate) {
        const end = new Date(String(endDate));
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    if (minRating && !isNaN(parseFloat(String(minRating)))) {
      where.rating = { gte: parseFloat(String(minRating)) };
    }

    if (hasPhone === 'true') {
      where.normalizedPhone = { not: '' };
    }

    const allowedSortFields = ['businessName', 'createdAt', 'rating', 'status', 'messageStatus', 'contactedAt', 'followUpDate'];
    const safeSortBy = allowedSortFields.includes(String(sortBy)) ? String(sortBy) : 'createdAt';
    const safeSortOrder = String(sortOrder).toLowerCase() === 'asc' ? 'asc' : 'desc';

    const [total, leads] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        skip,
        take: limitNum,
        orderBy: { [safeSortBy]: safeSortOrder },
        include: {
          whatsappMessages: {
            take: 3,
            orderBy: { createdAt: 'desc' }
          },
          followUps: {
            where: { status: 'PENDING' },
            take: 1,
            orderBy: { date: 'asc' }
          }
        }
      })
    ]);

    const [categoriesGroup, citiesGroup, statusesGroup, messageStatusesGroup] = await Promise.all([
      prisma.lead.groupBy({
        by: ['category'],
        where: { userId },
        _count: { category: true },
        orderBy: { _count: { category: 'desc' } },
        take: 20
      }),
      prisma.lead.groupBy({
        by: ['city'],
        where: { userId, city: { not: '' } },
        _count: { city: true },
        orderBy: { _count: { city: 'desc' } },
        take: 20
      }),
      prisma.lead.groupBy({
        by: ['status'],
        where: { userId },
        _count: { status: true }
      }),
      prisma.lead.groupBy({
        by: ['messageStatus'],
        where: { userId },
        _count: { messageStatus: true }
      })
    ]);

    return res.json({
      leads,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum)
      },
      filterOptions: {
        categories: categoriesGroup.map((c) => ({ name: c.category || 'General', count: c._count.category })),
        cities: citiesGroup.map((c) => ({ name: c.city || 'Unknown', count: c._count.city })),
        statuses: statusesGroup.map((s) => ({ name: s.status, count: s._count.status })),
        messageStatuses: messageStatusesGroup.map((m) => ({ name: m.messageStatus || 'NOT_SENT', count: m._count.messageStatus }))
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function getLeadById(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const { id } = req.params;

    const lead = await prisma.lead.findFirst({
      where: { id, userId },
      include: {
        contactHistory: { orderBy: { timestamp: 'desc' } },
        followUps: { orderBy: { date: 'asc' } },
        whatsappMessages: { orderBy: { createdAt: 'desc' } }
      }
    });

    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    return res.json(lead);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function createLead(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const {
      businessName,
      contactPerson,
      phone,
      whatsappNumber,
      country = 'IN (+91)',
      category = 'General Business',
      address,
      city,
      state,
      website,
      email,
      source = 'Manual Entry',
      status = 'PENDING',
      assignedTo,
      followUpDate,
      notes,
      rating = 0.0,
      reviews = 0,
      consentGiven = true,
      sendWhatsAppImmediately = true,
      templateContent,
      allowDuplicate = false
    } = req.body;

    // 1. Mandatory Business Name Validation
    if (!businessName || !businessName.trim()) {
      return res.status(400).json({ error: 'Business Name is mandatory' });
    }

    // 2. Mandatory Phone Validation
    if (!phone || !phone.trim()) {
      return res.status(400).json({ error: 'Phone Number is mandatory' });
    }

    // Determine default country code
    let defaultCountryCode = 'IN';
    if (country.includes('+971') || country.includes('AE')) defaultCountryCode = 'AE';
    else if (country.includes('+1') || country.includes('US')) defaultCountryCode = 'US';
    else if (country.includes('+44') || country.includes('GB')) defaultCountryCode = 'GB';
    else if (country.includes('+966') || country.includes('SA')) defaultCountryCode = 'SA';

    // Normalize phone numbers
    const phoneVal = normalizeAndValidatePhone(phone, defaultCountryCode);
    if (!phoneVal.normalizedPhone) {
      return res.status(400).json({ error: 'Invalid phone number format. Please provide a valid phone with country code.' });
    }

    let normalizedWhatsApp = phoneVal.normalizedPhone;
    if (whatsappNumber && whatsappNumber.trim()) {
      const waVal = normalizeAndValidatePhone(whatsappNumber, defaultCountryCode);
      if (waVal.normalizedPhone) {
        normalizedWhatsApp = waVal.normalizedPhone;
      }
    }

    // 3. Prevent Duplicate Submissions
    if (!allowDuplicate) {
      const existing = await prisma.lead.findFirst({
        where: {
          userId,
          OR: [
            { normalizedPhone: phoneVal.normalizedPhone },
            { businessName: businessName.trim() }
          ]
        }
      });

      if (existing) {
        return res.status(409).json({
          error: `Duplicate lead detected: A lead named '${existing.businessName}' with phone ${existing.phone} already exists in your database.`,
          duplicateLeadId: existing.id
        });
      }
    }

    // 4. Save Lead permanently to SQLite
    const lead = await prisma.lead.create({
      data: {
        userId,
        businessName: businessName.trim(),
        contactPerson: contactPerson?.trim() || null,
        phone: phone.trim(),
        normalizedPhone: phoneVal.normalizedPhone,
        whatsappNumber: whatsappNumber?.trim() || null,
        normalizedWhatsApp,
        country: country || 'IN (+91)',
        category: category || 'General Business',
        address: address?.trim() || null,
        city: city?.trim() || null,
        state: state?.trim() || null,
        website: website?.trim() || null,
        email: email?.trim() || null,
        source: source || 'Manual Entry',
        status: status || 'PENDING',
        assignedTo: assignedTo?.trim() || null,
        followUpDate: followUpDate ? new Date(followUpDate) : null,
        notes: notes?.trim() || null,
        rating: typeof rating === 'number' ? rating : parseFloat(rating) || 0.0,
        reviews: typeof reviews === 'number' ? reviews : parseInt(reviews, 10) || 0,
        consentGiven: Boolean(consentGiven),
        consentDate: consentGiven ? new Date() : null,
        messageStatus: 'NOT_SENT'
      }
    });

    // 5. Create Follow-up record if date was provided
    if (followUpDate) {
      await prisma.followUp.create({
        data: {
          leadId: lead.id,
          userId,
          title: `Initial Follow-up with ${lead.businessName}`,
          date: new Date(followUpDate),
          notes: notes || 'Scheduled upon lead creation',
          status: 'PENDING'
        }
      });
    }

    await prisma.activityLog.create({
      data: {
        userId,
        leadId: lead.id,
        action: 'LEAD_CREATED',
        details: `Created lead '${lead.businessName}' (${lead.phone}) from ${lead.source}`
      }
    });

    // 6. Automatic WhatsApp Message Integration (Phase 4)
    let whatsAppResult = null;
    if (sendWhatsAppImmediately) {
      if (!consentGiven) {
        // Must respect recipient consent per Meta policy
        await prisma.contactHistory.create({
          data: {
            leadId: lead.id,
            userId,
            action: 'WHATSAPP_SKIPPED_NO_CONSENT',
            notes: 'WhatsApp auto-send skipped: Communication consent was not granted by recipient.'
          }
        });
      } else {
        const settings = await prisma.settings.findUnique({ where: { userId } });
        whatsAppResult = await sendWhatsAppMessage({
          lead,
          templateContent,
          userId,
          companySignature: settings?.companySignature
        });
      }
    }

    // 7. Auto Excel Snapshot Sync (Phase 9)
    syncMasterExcelSnapshot().catch(() => { });

    // Fetch the updated lead record (which may have messageStatus updated)
    const finalLead = await prisma.lead.findUnique({
      where: { id: lead.id },
      include: {
        whatsappMessages: { take: 1, orderBy: { createdAt: 'desc' } }
      }
    });

    return res.status(201).json({
      lead: finalLead || lead,
      whatsAppResult
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function updateLead(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const { id } = req.params;
    const {
      businessName,
      contactPerson,
      phone,
      whatsappNumber,
      country,
      category,
      address,
      city,
      state,
      website,
      email,
      source,
      status,
      assignedTo,
      followUpDate,
      notes,
      rating,
      reviews,
      consentGiven
    } = req.body;

    const existing = await prisma.lead.findFirst({ where: { id, userId } });
    if (!existing) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    let normalizedPhone = existing.normalizedPhone;
    if (phone !== undefined && phone !== existing.phone) {
      const defaultCountryCode = (country || existing.country || 'IN').includes('+971') ? 'AE' : 'IN';
      const phoneVal = normalizeAndValidatePhone(phone, defaultCountryCode);
      normalizedPhone = phoneVal.normalizedPhone;
    }

    let normalizedWhatsApp = existing.normalizedWhatsApp;
    if (whatsappNumber !== undefined && whatsappNumber !== existing.whatsappNumber) {
      const defaultCountryCode = (country || existing.country || 'IN').includes('+971') ? 'AE' : 'IN';
      const waVal = normalizeAndValidatePhone(whatsappNumber, defaultCountryCode);
      normalizedWhatsApp = waVal.normalizedPhone;
    }

    const updated = await prisma.lead.update({
      where: { id },
      data: {
        businessName: businessName !== undefined ? businessName.trim() : existing.businessName,
        contactPerson: contactPerson !== undefined ? contactPerson?.trim() : existing.contactPerson,
        phone: phone !== undefined ? phone : existing.phone,
        normalizedPhone,
        whatsappNumber: whatsappNumber !== undefined ? whatsappNumber : existing.whatsappNumber,
        normalizedWhatsApp,
        country: country !== undefined ? country : existing.country,
        category: category !== undefined ? category : existing.category,
        address: address !== undefined ? address : existing.address,
        city: city !== undefined ? city : existing.city,
        state: state !== undefined ? state : existing.state,
        website: website !== undefined ? website : existing.website,
        email: email !== undefined ? email : existing.email,
        source: source !== undefined ? source : existing.source,
        status: status !== undefined ? status : existing.status,
        assignedTo: assignedTo !== undefined ? assignedTo : existing.assignedTo,
        followUpDate: followUpDate !== undefined ? (followUpDate ? new Date(followUpDate) : null) : existing.followUpDate,
        notes: notes !== undefined ? notes : existing.notes,
        rating: rating !== undefined ? parseFloat(rating) : existing.rating,
        reviews: reviews !== undefined ? parseInt(reviews, 10) : existing.reviews,
        consentGiven: consentGiven !== undefined ? Boolean(consentGiven) : existing.consentGiven,
        consentDate: consentGiven && !existing.consentGiven ? new Date() : existing.consentDate
      }
    });

    await prisma.activityLog.create({
      data: {
        userId,
        leadId: id,
        action: 'LEAD_EDITED',
        details: `Updated details for ${updated.businessName}`
      }
    });

    syncMasterExcelSnapshot().catch(() => { });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function deleteLead(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const { id } = req.params;

    const existing = await prisma.lead.findFirst({ where: { id, userId } });
    if (!existing) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    await prisma.lead.delete({ where: { id } });

    await prisma.activityLog.create({
      data: {
        userId,
        action: 'LEAD_DELETED',
        details: `Deleted lead: ${existing.businessName}`
      }
    });

    syncMasterExcelSnapshot().catch(() => { });

    return res.json({ success: true, message: `Lead '${existing.businessName}' deleted` });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function bulkUpdateStatus(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const { leadIds, status } = req.body;

    if (!Array.isArray(leadIds) || leadIds.length === 0 || !status) {
      return res.status(400).json({ error: 'leadIds array and status are required' });
    }

    const updated = await prisma.lead.updateMany({
      where: {
        id: { in: leadIds },
        userId
      },
      data: { status }
    });

    syncMasterExcelSnapshot().catch(() => { });

    return res.json({ success: true, updatedCount: updated.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function bulkDeleteLeads(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const { leadIds } = req.body;

    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ error: 'leadIds array is required' });
    }

    const deleted = await prisma.lead.deleteMany({
      where: {
        id: { in: leadIds },
        userId
      }
    });

    syncMasterExcelSnapshot().catch(() => { });

    return res.json({ success: true, deletedCount: deleted.count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}
