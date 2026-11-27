import { Lead, MessageTemplate, DashboardMetricsResponse, OutreachSessionResponse } from '../types';
import { buildWhatsAppUrl, renderTemplate } from '../utils/whatsapp';

const STORAGE_KEY = 'pjn_local_leads_v1';
const TEMPLATES_KEY = 'pjn_local_templates_v1';

export const INITIAL_SEEDED_LEADS: Lead[] = [
  {
    id: 'lead-seed-1',
    userId: 'default-user-id',
    businessName: 'Skyline Real Estate Consultants',
    contactPerson: 'Rajesh Kumar',
    phone: '+91 98765 43210',
    normalizedPhone: '919876543210',
    whatsappNumber: '+91 98765 43210',
    normalizedWhatsApp: '919876543210',
    country: 'IN (+91)',
    category: 'Real Estate',
    address: 'Suite 402, MG Road',
    city: 'Bangalore',
    state: 'Karnataka',
    website: 'https://skylinerealty.in',
    email: 'contact@skylinerealty.in',
    source: 'Manual Entry',
    status: 'PENDING',
    messageStatus: 'NOT_SENT',
    rating: 4.8,
    reviews: 42,
    consentGiven: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'lead-seed-2',
    userId: 'default-user-id',
    businessName: 'Apex Construction Pvt Ltd',
    contactPerson: 'Suresh Patel',
    phone: '+91 98234 56789',
    normalizedPhone: '919823456789',
    country: 'IN (+91)',
    category: 'Construction',
    address: 'Plot 12, Industrial Area',
    city: 'Mumbai',
    state: 'Maharashtra',
    website: 'https://apexconstruction.com',
    email: 'info@apexconstruction.com',
    source: 'File Import',
    status: 'CONTACTED',
    messageStatus: 'SENT',
    rating: 4.5,
    reviews: 28,
    consentGiven: true,
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString()
  },
  {
    id: 'lead-seed-3',
    userId: 'default-user-id',
    businessName: 'Decor N More LLC',
    contactPerson: 'Sarah Jenkins',
    phone: '+971 56 644 5055',
    normalizedPhone: '971566445055',
    country: 'AE (+971)',
    category: 'Interior Design',
    address: 'Business Bay Tower B',
    city: 'Dubai',
    state: 'Dubai',
    website: 'https://decornmore.ae',
    email: 'contact@decornmore.ae',
    source: 'Manual Entry',
    status: 'INTERESTED',
    messageStatus: 'DELIVERED',
    rating: 4.9,
    reviews: 65,
    consentGiven: true,
    createdAt: new Date(Date.now() - 172800000).toISOString(),
    updatedAt: new Date(Date.now() - 172800000).toISOString()
  }
];

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  {
    id: 'tpl-1',
    name: 'General Business Outreach',
    category: 'General Business',
    content: `Hello {{business_name}},\n\nGreetings from PJN Technologies!\n\nWe provide professional website development, software development, CRM solutions, and business automation services.\n\nWe would love to understand your business requirements and explore how our solutions can support your business growth.\n\nVisit our website: https://pjntech.com/\n\nThank you,\nPJN Technologies`,
    isDefault: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: 'tpl-2',
    name: 'Real Estate Intro',
    category: 'Real Estate',
    content: `Hi {{business_name}} Team 👋\n\nWe noticed your listings and love the properties you showcase in {{city}}!\n\nWe help top real estate agencies capture and convert 3x more buyer leads through automated WhatsApp CRM and custom property portals.\n\nWould you be open to a quick 5-min demo this week?\n\n— PJN Technologies (https://pjntech.com/)`,
    isDefault: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

function getStoredLeads(): Lead[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEEDED_LEADS));
      return INITIAL_SEEDED_LEADS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_SEEDED_LEADS;
  } catch {
    return INITIAL_SEEDED_LEADS;
  }
}

function saveStoredLeads(leads: Lead[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
  } catch (e) {
    console.error('Failed to save to localStorage', e);
  }
}

export function normalizeLocalPhone(phoneStr: string, defaultCountry = 'IN (+91)'): string {
  const digits = (phoneStr || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    if (defaultCountry.includes('+971')) return `971${digits}`;
    if (defaultCountry.includes('+1')) return `1${digits}`;
    if (defaultCountry.includes('+44')) return `44${digits}`;
    return `91${digits}`;
  }
  return digits;
}

export function getLocalLeads(params?: Record<string, any>) {
  let leads = getStoredLeads();
  const search = (params?.search || '').toLowerCase().trim();
  const category = params?.category || 'ALL';
  const city = params?.city || 'ALL';
  const status = params?.status || 'ALL';
  const messageStatus = params?.messageStatus || 'ALL';

  if (search) {
    leads = leads.filter((l) =>
      l.businessName.toLowerCase().includes(search) ||
      (l.phone && l.phone.includes(search)) ||
      (l.city && l.city.toLowerCase().includes(search)) ||
      (l.category && l.category.toLowerCase().includes(search))
    );
  }

  if (category !== 'ALL') {
    leads = leads.filter((l) => l.category.toLowerCase() === category.toLowerCase());
  }
  if (city !== 'ALL') {
    leads = leads.filter((l) => (l.city || '').toLowerCase() === city.toLowerCase());
  }
  if (status !== 'ALL') {
    leads = leads.filter((l) => l.status === status);
  }
  if (messageStatus !== 'ALL') {
    leads = leads.filter((l) => l.messageStatus === messageStatus);
  }

  // Categories & cities for filters
  const allLeads = getStoredLeads();
  const catMap = new Map<string, number>();
  const cityMap = new Map<string, number>();
  allLeads.forEach((l) => {
    if (l.category) catMap.set(l.category, (catMap.get(l.category) || 0) + 1);
    if (l.city) cityMap.set(l.city, (cityMap.get(l.city) || 0) + 1);
  });

  const categories = Array.from(catMap.entries()).map(([category, count]) => ({ category, name: category, count }));
  const cities = Array.from(cityMap.entries()).map(([city, count]) => ({ city, name: city, count }));

  const page = parseInt(params?.page || '1', 10);
  const limit = parseInt(params?.limit || '25', 10);
  const total = leads.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIndex = (page - 1) * limit;
  const paginatedLeads = leads.slice(startIndex, startIndex + limit);

  return {
    leads: paginatedLeads,
    pagination: {
      total,
      page,
      limit,
      totalPages
    },
    filterOptions: {
      categories,
      cities
    }
  };
}

export function createLocalLead(leadData: Partial<Lead> & { sendWhatsAppImmediately?: boolean }) {
  const currentLeads = getStoredLeads();
  const phone = (leadData.phone || '').trim();
  const normalizedPhone = normalizeLocalPhone(phone, leadData.country || 'IN (+91)');

  const newLead: Lead = {
    id: `local-${Date.now()}`,
    userId: 'default-user-id',
    businessName: leadData.businessName?.trim() || 'New Lead',
    contactPerson: leadData.contactPerson?.trim() || '',
    phone,
    normalizedPhone,
    whatsappNumber: leadData.whatsappNumber?.trim() || phone,
    normalizedWhatsApp: normalizedPhone,
    country: leadData.country || 'IN (+91)',
    category: leadData.category || 'General Business',
    address: leadData.address || '',
    city: leadData.city || '',
    state: leadData.state || '',
    website: leadData.website || '',
    email: leadData.email || '',
    source: leadData.source || 'Manual Entry',
    status: 'PENDING',
    messageStatus: 'MANUAL_SEND_REQUIRED',
    consentGiven: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const updatedList = [newLead, ...currentLeads];
  saveStoredLeads(updatedList);

  const defaultTemplate = `Hello {{business_name}},\n\nGreetings from PJN Technologies!\n\nWe provide professional website development, software development, CRM solutions, and business automation services.\n\nWe would love to understand your business requirements and explore how our solutions can support your business growth.\n\nVisit our website: https://pjntech.com/\n\nThank you,\nPJN Technologies`;
  const message = renderTemplate(defaultTemplate, newLead);
  const clickToChatUrl = buildWhatsAppUrl(normalizedPhone, message);

  return {
    lead: newLead,
    whatsAppResult: {
      success: true,
      status: 'MANUAL_SEND_REQUIRED',
      clickToChatUrl
    }
  };
}

export function updateLocalLead(id: string, data: Partial<Lead>) {
  const leads = getStoredLeads();
  const idx = leads.findIndex((l) => l.id === id);
  if (idx !== -1) {
    leads[idx] = { ...leads[idx], ...data, updatedAt: new Date().toISOString() };
    saveStoredLeads(leads);
    return leads[idx];
  }
  return null;
}

export function deleteLocalLead(id: string) {
  const leads = getStoredLeads();
  const filtered = leads.filter((l) => l.id !== id);
  saveStoredLeads(filtered);
  return { success: true, id };
}

export function bulkUpdateLocalStatus(leadIds: string[], status: string) {
  const leads = getStoredLeads();
  const set = new Set(leadIds);
  leads.forEach((l) => {
    if (set.has(l.id)) {
      l.status = status as any;
      l.updatedAt = new Date().toISOString();
    }
  });
  saveStoredLeads(leads);
  return { success: true, count: leadIds.length };
}

export function bulkDeleteLocalLeads(leadIds: string[]) {
  const set = new Set(leadIds);
  const leads = getStoredLeads().filter((l) => !set.has(l.id));
  saveStoredLeads(leads);
  return { success: true, count: leadIds.length };
}

export function getLocalTemplates(): MessageTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (!raw) {
      localStorage.setItem(TEMPLATES_KEY, JSON.stringify(DEFAULT_TEMPLATES));
      return DEFAULT_TEMPLATES;
    }
    return JSON.parse(raw);
  } catch {
    return DEFAULT_TEMPLATES;
  }
}

export function getLocalDashboardStats(): DashboardMetricsResponse {
  const leads = getStoredLeads();
  const totalLeads = leads.length;
  const contactedLeads = leads.filter((l) => l.status === 'CONTACTED').length;
  const pendingLeads = leads.filter((l) => l.status === 'PENDING').length;
  const convertedLeads = leads.filter((l) => l.status === 'CONVERTED').length;
  const followUpLeads = leads.filter((l) => l.status === 'FOLLOW_UP').length;
  const interestedLeads = leads.filter((l) => l.status === 'INTERESTED').length;
  const notInterestedLeads = leads.filter((l) => l.status === 'NOT_INTERESTED').length;
  const whatsappOpened = leads.filter((l) => l.status === 'WHATSAPP_OPENED').length;

  return {
    metrics: {
      totalLeads,
      pendingLeads,
      whatsappOpened,
      contactedLeads,
      followUpLeads,
      interestedLeads,
      convertedLeads,
      notInterestedLeads,
      totalWithPhone: totalLeads,
      remainingToContact: pendingLeads,
      sentMessages: contactedLeads
    },
    statusBreakdown: [
      { name: 'Pending', count: pendingLeads, color: '#3B82F6' },
      { name: 'Contacted', count: contactedLeads, color: '#10B981' },
      { name: 'Interested', count: interestedLeads, color: '#14B8A6' },
      { name: 'Follow-Up', count: followUpLeads, color: '#F59E0B' },
      { name: 'Converted', count: convertedLeads, color: '#059669' }
    ],
    categoryDistribution: [
      { name: 'Real Estate', value: leads.filter((l) => l.category === 'Real Estate').length || 1 },
      { name: 'Construction', value: leads.filter((l) => l.category === 'Construction').length || 1 },
      { name: 'Interior Design', value: leads.filter((l) => l.category === 'Interior Design').length || 1 }
    ],
    recentActivities: [],
    todayFollowUps: []
  };
}

export function getLocalOutreachSession(statusFilter = 'PENDING,WHATSAPP_OPENED,FOLLOW_UP'): OutreachSessionResponse {
  const leads = getStoredLeads();
  const statuses = statusFilter.split(',');
  const eligible = leads.filter((l) => statuses.includes(l.status));
  const currentLead = eligible[0] || null;

  let messagePreview = '';
  let whatsAppUrl = '';
  if (currentLead) {
    const defaultTemplate = `Hello {{business_name}},\n\nGreetings from PJN Technologies!\n\nWe provide professional website development, software development, CRM solutions, and business automation services.\n\nWe would love to understand your business requirements and explore how our solutions can support your business growth.\n\nVisit our website: https://pjntech.com/\n\nThank you,\nPJN Technologies`;
    messagePreview = renderTemplate(defaultTemplate, currentLead);
    whatsAppUrl = buildWhatsAppUrl(currentLead.normalizedPhone || currentLead.phone || '', messagePreview);
  }

  return {
    session: {
      totalEligible: eligible.length,
      contactedCount: leads.filter((l) => l.status === 'CONTACTED').length,
      whatsappOpenedCount: leads.filter((l) => l.status === 'WHATSAPP_OPENED').length,
      remainingCount: eligible.length,
      processedCount: leads.length - eligible.length,
      progressText: `${leads.length - eligible.length} of ${leads.length} leads processed`
    },
    lead: currentLead,
    messagePreview,
    whatsAppUrl
  };
}

export function localOpenWhatsApp(leadId: string, customMessage?: string) {
  const leads = getStoredLeads();
  const lead = leads.find((l) => l.id === leadId);
  if (!lead) throw new Error('Lead not found');

  lead.status = 'WHATSAPP_OPENED';
  lead.messageStatus = 'MANUAL_SEND_REQUIRED';
  lead.updatedAt = new Date().toISOString();
  saveStoredLeads(leads);

  const phone = lead.normalizedWhatsApp || lead.normalizedPhone || lead.phone || '';
  const message = customMessage || `Hello ${lead.businessName},\n\nGreetings from PJN Technologies! https://pjntech.com/`;
  const whatsAppUrl = buildWhatsAppUrl(phone, message);

  return {
    success: true,
    lead,
    whatsAppUrl
  };
}
