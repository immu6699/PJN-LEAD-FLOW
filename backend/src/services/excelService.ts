import * as XLSX from 'xlsx';
import path from 'path';
import fs from 'fs';
import { PrismaClient, Lead } from '@prisma/client';

const prisma = new PrismaClient();

// Directory for permanent auto-sync snapshots
const EXPORTS_DIR = path.resolve(__dirname, '../../storage/exports');

function ensureExportsDirExists() {
  if (!fs.existsSync(EXPORTS_DIR)) {
    fs.mkdirSync(EXPORTS_DIR, { recursive: true });
  }
}

/**
 * Prevents CSV/Excel formula injection by escaping dangerous leading characters.
 */
export function sanitizeCellValue(val: any): string {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function calculateColumnWidths(data: any[][]): { wch: number }[] {
  if (data.length === 0) return [];
  const colCount = Math.max(...data.map(row => row.length));
  const widths: number[] = new Array(colCount).fill(10);

  for (const row of data) {
    for (let c = 0; c < row.length; c++) {
      const cellVal = row[c] !== null && row[c] !== undefined ? String(row[c]) : '';
      if (cellVal.length + 3 > widths[c]) {
        widths[c] = Math.min(60, cellVal.length + 3);
      }
    }
  }

  return widths.map(w => ({ wch: w }));
}

export interface BuildWorkbookOptions {
  leads: any[];
  messages?: any[];
  followUps?: any[];
  summaryOnly?: boolean;
}

export function buildMultiSheetWorkbook(options: BuildWorkbookOptions): XLSX.WorkBook {
  const { leads, messages = [], followUps = [] } = options;
  const wb = XLSX.utils.book_new();

  // ==========================================
  // SHEET 1: ALL / FILTERED LEADS
  // ==========================================
  const leadsHeader = [
    '#',
    'Lead ID',
    'Business Name',
    'Contact Person',
    'Phone Number',
    'WhatsApp Number',
    'Email Address',
    'Business Category',
    'City',
    'State',
    'Business Address',
    'Website',
    'Lead Source',
    'Lead Status',
    'WhatsApp Message Status',
    'Consent Given',
    'Rating',
    'Reviews',
    'Last Contacted Date',
    'Follow-up Date',
    'Created Date',
    'Notes'
  ];

  const leadsRows = leads.map((l, idx) => [
    idx + 1,
    sanitizeCellValue(l.id),
    sanitizeCellValue(l.businessName),
    sanitizeCellValue(l.contactPerson || ''),
    sanitizeCellValue(l.phone || ''),
    sanitizeCellValue(l.whatsappNumber || l.normalizedWhatsApp || ''),
    sanitizeCellValue(l.email || ''),
    sanitizeCellValue(l.category || ''),
    sanitizeCellValue(l.city || ''),
    sanitizeCellValue(l.state || ''),
    sanitizeCellValue(l.address || ''),
    sanitizeCellValue(l.website || ''),
    sanitizeCellValue(l.source || 'Manual Entry'),
    sanitizeCellValue(l.status),
    sanitizeCellValue(l.messageStatus || 'NOT_SENT'),
    l.consentGiven ? 'YES' : 'NO',
    l.rating || 0,
    l.reviews || 0,
    l.contactedAt ? new Date(l.contactedAt).toISOString().split('T')[0] : '',
    l.followUpDate ? new Date(l.followUpDate).toISOString().split('T')[0] : '',
    l.createdAt ? new Date(l.createdAt).toISOString().split('T')[0] : '',
    sanitizeCellValue(l.notes || '')
  ]);

  const wsLeadsData = [leadsHeader, ...leadsRows];
  const wsLeads = XLSX.utils.aoa_to_sheet(wsLeadsData);
  wsLeads['!cols'] = calculateColumnWidths(wsLeadsData);
  XLSX.utils.book_append_sheet(wb, wsLeads, 'All Leads');

  // ==========================================
  // SHEET 2: WHATSAPP MESSAGE HISTORY
  // ==========================================
  const msgHeader = [
    '#',
    'Message Record ID',
    'Lead ID',
    'Business Name',
    'Recipient Phone',
    'Template Name',
    'Message Content',
    'Provider Message ID',
    'Delivery Status',
    'Attempts',
    'Sent Date',
    'Delivered Date',
    'Read Date',
    'Failure Reason'
  ];

  const msgRows = messages.map((m, idx) => [
    idx + 1,
    sanitizeCellValue(m.id),
    sanitizeCellValue(m.leadId),
    sanitizeCellValue(m.lead?.businessName || ''),
    sanitizeCellValue(m.recipientPhone),
    sanitizeCellValue(m.templateName || 'Direct Message'),
    sanitizeCellValue(m.messageContent),
    sanitizeCellValue(m.providerMessageId || ''),
    sanitizeCellValue(m.status),
    m.attemptCount || 1,
    m.sentAt ? new Date(m.sentAt).toISOString() : '',
    m.deliveredAt ? new Date(m.deliveredAt).toISOString() : '',
    m.readAt ? new Date(m.readAt).toISOString() : '',
    sanitizeCellValue(m.failureReason || '')
  ]);

  const wsMsgData = [msgHeader, ...msgRows];
  const wsMsg = XLSX.utils.aoa_to_sheet(wsMsgData);
  wsMsg['!cols'] = calculateColumnWidths(wsMsgData);
  XLSX.utils.book_append_sheet(wb, wsMsg, 'WhatsApp History');

  // ==========================================
  // SHEET 3: FOLLOW-UP RECORDS
  // ==========================================
  const followUpHeader = [
    '#',
    'Follow-up ID',
    'Lead ID',
    'Business Name',
    'Phone',
    'Follow-up Title',
    'Scheduled Date',
    'Scheduled Time',
    'Status',
    'Notes'
  ];

  const followUpRows = followUps.map((f, idx) => [
    idx + 1,
    sanitizeCellValue(f.id),
    sanitizeCellValue(f.leadId),
    sanitizeCellValue(f.lead?.businessName || ''),
    sanitizeCellValue(f.lead?.phone || ''),
    sanitizeCellValue(f.title),
    f.date ? new Date(f.date).toISOString().split('T')[0] : '',
    sanitizeCellValue(f.time || ''),
    sanitizeCellValue(f.status),
    sanitizeCellValue(f.notes || '')
  ]);

  const wsFollowData = [followUpHeader, ...followUpRows];
  const wsFollow = XLSX.utils.aoa_to_sheet(wsFollowData);
  wsFollow['!cols'] = calculateColumnWidths(wsFollowData);
  XLSX.utils.book_append_sheet(wb, wsFollow, 'Follow-up Records');

  // ==========================================
  // SHEET 4: LEAD SUMMARY
  // ==========================================
  const totalCount = leads.length;
  const statusCounts: Record<string, number> = {};
  const msgStatusCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};

  for (const l of leads) {
    statusCounts[l.status] = (statusCounts[l.status] || 0) + 1;
    const mStatus = l.messageStatus || 'NOT_SENT';
    msgStatusCounts[mStatus] = (msgStatusCounts[mStatus] || 0) + 1;
    const cat = l.category || 'General';
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
  }

  const summaryData: any[][] = [
    ['PJN LEADFLOW — LEAD & OUTREACH SUMMARY REPORT'],
    ['Generated At:', new Date().toISOString()],
    ['Total Database Leads:', totalCount],
    [],
    ['--- LEADS BY LIFECYCLE STATUS ---'],
    ['Status', 'Count', 'Percentage']
  ];

  for (const [st, cnt] of Object.entries(statusCounts)) {
    summaryData.push([st, cnt, `${((cnt / Math.max(1, totalCount)) * 100).toFixed(1)}%`]);
  }

  summaryData.push([]);
  summaryData.push(['--- WHATSAPP MESSAGING STATUS ---']);
  summaryData.push(['Message Status', 'Count', 'Percentage']);

  for (const [mst, cnt] of Object.entries(msgStatusCounts)) {
    summaryData.push([mst, cnt, `${((cnt / Math.max(1, totalCount)) * 100).toFixed(1)}%`]);
  }

  summaryData.push([]);
  summaryData.push(['--- TOP BUSINESS CATEGORIES ---']);
  summaryData.push(['Category', 'Lead Count']);

  const sortedCats = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]).slice(0, 10);
  for (const [c, cnt] of sortedCats) {
    summaryData.push([c, cnt]);
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary['!cols'] = calculateColumnWidths(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Lead Summary');

  // ==========================================
  // SHEET 5: FAILED MESSAGES
  // ==========================================
  const failedMessages = messages.filter(m => m.status === 'FAILED');
  const failedHeader = [
    '#',
    'Message ID',
    'Business Name',
    'Recipient Phone',
    'Attempt Count',
    'Failure Reason',
    'Last Attempt Timestamp'
  ];

  const failedRows = failedMessages.map((m, idx) => [
    idx + 1,
    sanitizeCellValue(m.id),
    sanitizeCellValue(m.lead?.businessName || ''),
    sanitizeCellValue(m.recipientPhone),
    m.attemptCount || 1,
    sanitizeCellValue(m.failureReason || 'Unknown error'),
    m.updatedAt ? new Date(m.updatedAt).toISOString() : ''
  ]);

  const wsFailedData = [failedHeader, ...failedRows];
  const wsFailed = XLSX.utils.aoa_to_sheet(wsFailedData);
  wsFailed['!cols'] = calculateColumnWidths(wsFailedData);
  XLSX.utils.book_append_sheet(wb, wsFailed, 'Failed Messages');

  return wb;
}

// Background lock flag for atomic Excel synchronization
let isSyncing = false;

/**
 * Background auto-sync of master Excel backup (PJN_Leadflow_Master.xlsx and daily snapshot).
 * Implements atomic replacement with .tmp file to prevent locks and corruption.
 */
export async function syncMasterExcelSnapshot(): Promise<void> {
  if (isSyncing) return;
  isSyncing = true;

  try {
    ensureExportsDirExists();

    const [leads, messages, followUps] = await Promise.all([
      prisma.lead.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.whatsAppMessage.findMany({
        include: { lead: { select: { businessName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 500
      }),
      prisma.followUp.findMany({
        include: { lead: { select: { businessName: true, phone: true } } },
        orderBy: { date: 'desc' },
        take: 500
      })
    ]);

    const wb = buildMultiSheetWorkbook({ leads, messages, followUps });
    const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });

    const masterPath = path.join(EXPORTS_DIR, 'PJN_Leadflow_Master.xlsx');
    const masterTmp = path.join(EXPORTS_DIR, 'PJN_Leadflow_Master.tmp.xlsx');

    const todayDate = new Date().toISOString().split('T')[0];
    const dailyPath = path.join(EXPORTS_DIR, `PJN_Leadflow_Backup_${todayDate}.xlsx`);
    const dailyTmp = path.join(EXPORTS_DIR, `PJN_Leadflow_Backup_${todayDate}.tmp.xlsx`);

    // Write atomically: write to temp file then rename
    fs.writeFileSync(masterTmp, buffer);
    if (fs.existsSync(masterPath)) {
      try { fs.unlinkSync(masterPath); } catch (_) {}
    }
    fs.renameSync(masterTmp, masterPath);

    fs.writeFileSync(dailyTmp, buffer);
    if (fs.existsSync(dailyPath)) {
      try { fs.unlinkSync(dailyPath); } catch (_) {}
    }
    fs.renameSync(dailyTmp, dailyPath);
  } catch (err) {
    console.error('Failed to auto-sync Excel snapshot:', err);
  } finally {
    isSyncing = false;
  }
}
