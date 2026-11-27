import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';
import * as XLSX from 'xlsx';
import { AuthenticatedRequest } from '../middleware/auth';
import { buildMultiSheetWorkbook, sanitizeCellValue } from '../services/excelService';
import { exportLeadsToPDFBuffer } from '../utils/pdfExporter';

const prisma = new PrismaClient();

async function getFilteredLeadsForExport(userId: string, query: any) {
  const { search, category, status, messageStatus, city, leadIds, todayOnly, startDate, endDate } = query;
  const where: any = { userId };

  if (leadIds) {
    const ids = String(leadIds).split(',').map((id) => id.trim()).filter(Boolean);
    if (ids.length > 0) {
      where.id = { in: ids };
      return prisma.lead.findMany({ where, orderBy: { createdAt: 'desc' } });
    }
  }

  if (todayOnly === 'true' || todayOnly === true) {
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

  if (search) {
    const q = String(search).trim();
    where.OR = [
      { businessName: { contains: q } },
      { contactPerson: { contains: q } },
      { phone: { contains: q } },
      { normalizedPhone: { contains: q } },
      { email: { contains: q } },
      { category: { contains: q } },
      { city: { contains: q } }
    ];
  }

  if (category && category !== 'ALL') where.category = String(category);
  if (city && city !== 'ALL') where.city = String(city);
  if (status && status !== 'ALL') where.status = String(status);
  if (messageStatus && messageStatus !== 'ALL') where.messageStatus = String(messageStatus);

  return prisma.lead.findMany({ where, orderBy: { createdAt: 'desc' } });
}

export async function exportExcel(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const leads = await getFilteredLeadsForExport(userId, req.query);

    const leadIds = leads.map(l => l.id);

    const [messages, followUps] = await Promise.all([
      prisma.whatsAppMessage.findMany({
        where: { leadId: { in: leadIds }, userId },
        include: { lead: { select: { businessName: true } } },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.followUp.findMany({
        where: { leadId: { in: leadIds }, userId },
        include: { lead: { select: { businessName: true, phone: true } } },
        orderBy: { date: 'desc' }
      })
    ]);

    const wb = buildMultiSheetWorkbook({ leads, messages, followUps });
    const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=PJN_Leadflow_Report_${Date.now()}.xlsx`);
    return res.send(buffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function exportCSV(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const leads = await getFilteredLeadsForExport(userId, req.query);

    const wb = buildMultiSheetWorkbook({ leads });
    const firstSheetName = wb.SheetNames[0];
    const csvContent = XLSX.utils.sheet_to_csv(wb.Sheets[firstSheetName]);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=PJN_Leads_${Date.now()}.csv`);
    return res.send(csvContent);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function exportPDF(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';
    const leads = await getFilteredLeadsForExport(userId, req.query);
    const settings = await prisma.settings.findUnique({ where: { userId } });

    const pdfBuffer = await exportLeadsToPDFBuffer(leads, settings?.companyName || 'PJN Technologies');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=PJN_Leads_${Date.now()}.pdf`);
    return res.send(pdfBuffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function downloadMasterSnapshot(req: AuthenticatedRequest, res: Response) {
  try {
    const masterPath = path.resolve(__dirname, '../../storage/exports/PJN_Leadflow_Master.xlsx');
    if (!fs.existsSync(masterPath)) {
      return res.status(404).json({ error: 'Master snapshot not generated yet. Please perform an export or lead creation first.' });
    }
    return res.download(masterPath, 'PJN_Leadflow_Master.xlsx');
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}
