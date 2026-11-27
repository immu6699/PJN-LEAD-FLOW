import axios from 'axios';
import {
  Lead,
  MessageTemplate,
  ImportJob,
  ImportPreviewData,
  Settings,
  OutreachSessionResponse,
  DashboardMetricsResponse,
  FollowUp
} from '../types';
import {
  getLocalLeads,
  createLocalLead,
  updateLocalLead,
  deleteLocalLead,
  bulkUpdateLocalStatus,
  bulkDeleteLocalLeads,
  getLocalTemplates,
  getLocalDashboardStats,
  getLocalOutreachSession,
  localOpenWhatsApp
} from './localStore';

const api = axios.create({
  baseURL: '/api'
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('pjn_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Interceptor to detect when Vercel rewrites /api requests to index.html
api.interceptors.response.use(
  (response) => {
    if (typeof response.data === 'string' && response.data.trim().startsWith('<!DOCTYPE html>')) {
      const error: any = new Error('Backend server is not running on this host (received HTML SPA rewrite).');
      error.isHtmlRewrite = true;
      return Promise.reject(error);
    }
    return response;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export const authService = {
  login: async (email: string, password?: string) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.data?.token) {
        localStorage.setItem('pjn_token', res.data.token);
      }
      return res.data;
    } catch {
      // Offline / standalone demo fallback
      const token = 'mock-jwt-token';
      localStorage.setItem('pjn_token', token);
      return {
        token,
        user: {
          id: 'default-user-id',
          email: email || 'admin@pjntechnologies.com',
          name: 'PJN Admin',
          role: 'ADMIN'
        }
      };
    }
  },
  getProfile: async () => {
    try {
      const res = await api.get('/auth/profile');
      if (res.data && res.data.id) return res.data;
      throw new Error('Invalid profile');
    } catch {
      return {
        id: 'default-user-id',
        email: 'admin@pjntechnologies.com',
        name: 'PJN Admin',
        role: 'ADMIN'
      };
    }
  },
  logout: () => {
    localStorage.removeItem('pjn_token');
  }
};

export const leadsService = {
  getLeads: async (params?: Record<string, any>) => {
    try {
      const res = await api.get('/leads', { params });
      if (res.data && Array.isArray(res.data.leads)) {
        return res.data;
      }
      throw new Error('Invalid leads data');
    } catch {
      return getLocalLeads(params);
    }
  },
  getLeadById: async (id: string) => {
    try {
      const res = await api.get(`/leads/${id}`);
      return res.data;
    } catch {
      const { leads } = getLocalLeads();
      return leads.find((l) => l.id === id) || null;
    }
  },
  createLead: async (leadData: Partial<Lead> & { sendWhatsAppImmediately?: boolean; allowDuplicate?: boolean; templateContent?: string }) => {
    try {
      const res = await api.post('/leads', leadData);
      if (res.data && res.data.lead) {
        return res.data;
      }
      throw new Error('Invalid response from backend');
    } catch (err: any) {
      if (err.response?.status === 409) {
        throw err; // preserve duplicate warning if backend detected it
      }
      return createLocalLead(leadData);
    }
  },
  updateLead: async (id: string, leadData: Partial<Lead>) => {
    try {
      const res = await api.put(`/leads/${id}`, leadData);
      return res.data;
    } catch {
      return updateLocalLead(id, leadData);
    }
  },
  deleteLead: async (id: string) => {
    try {
      const res = await api.delete(`/leads/${id}`);
      return res.data;
    } catch {
      return deleteLocalLead(id);
    }
  },
  bulkUpdateStatus: async (leadIds: string[], status: string) => {
    try {
      const res = await api.post('/leads/bulk-status', { leadIds, status });
      return res.data;
    } catch {
      return bulkUpdateLocalStatus(leadIds, status);
    }
  },
  bulkDeleteLeads: async (leadIds: string[]) => {
    try {
      const res = await api.post('/leads/bulk-delete', { leadIds });
      return res.data;
    } catch {
      return bulkDeleteLocalLeads(leadIds);
    }
  }
};

export const importService = {
  uploadFile: async (file: File): Promise<ImportPreviewData> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post('/imports/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return res.data;
  },
  processImport: async (payload: {
    items: any[];
    fileName: string;
    fileType: string;
    fileSize: number;
    duplicateStrategy: 'skip' | 'update' | 'import_as_new';
  }) => {
    const res = await api.post('/imports/process', payload);
    return res.data;
  },
  getHistory: async (): Promise<ImportJob[]> => {
    const res = await api.get('/imports/history');
    return res.data;
  }
};

export const outreachService = {
  getSession: async (statusFilter = 'PENDING,WHATSAPP_OPENED,FOLLOW_UP'): Promise<OutreachSessionResponse> => {
    try {
      const res = await api.get('/outreach/session', { params: { statusFilter } });
      if (res.data && (res.data.lead !== undefined || res.data.session !== undefined)) {
        return res.data;
      }
      throw new Error('Invalid outreach session');
    } catch {
      return getLocalOutreachSession(statusFilter);
    }
  },
  openWhatsApp: async (leadId: string, customMessage?: string) => {
    try {
      const res = await api.post('/outreach/open-whatsapp', { leadId, customMessage });
      if (res.data && res.data.whatsAppUrl) {
        return res.data;
      }
      throw new Error('Invalid open WhatsApp response');
    } catch {
      return localOpenWhatsApp(leadId, customMessage);
    }
  },
  markContacted: async (leadId: string, notes?: string) => {
    try {
      const res = await api.post('/outreach/mark-contacted', { leadId, notes });
      return res.data;
    } catch {
      return updateLocalLead(leadId, { status: 'CONTACTED', contactedAt: new Date().toISOString() });
    }
  },
  nextLead: async (currentLeadId?: string) => {
    try {
      const res = await api.post('/outreach/next', { currentLeadId });
      return res.data;
    } catch {
      return getLocalOutreachSession();
    }
  }
};

export const templateService = {
  getTemplates: async (): Promise<MessageTemplate[]> => {
    try {
      const res = await api.get('/templates');
      if (Array.isArray(res.data)) {
        return res.data;
      }
      throw new Error('Invalid templates');
    } catch {
      return getLocalTemplates();
    }
  },
  createTemplate: async (data: Partial<MessageTemplate>) => {
    const res = await api.post('/templates', data);
    return res.data;
  },
  updateTemplate: async (id: string, data: Partial<MessageTemplate>) => {
    const res = await api.put(`/templates/${id}`, data);
    return res.data;
  },
  deleteTemplate: async (id: string) => {
    const res = await api.delete(`/templates/${id}`);
    return res.data;
  }
};

export const followUpService = {
  createFollowUp: async (data: { leadId: string; date: string; title?: string; time?: string; notes?: string }) => {
    const res = await api.post('/follow-ups', data);
    return res.data;
  },
  getTodayFollowUps: async (): Promise<FollowUp[]> => {
    try {
      const res = await api.get('/follow-ups/today');
      return Array.isArray(res.data) ? res.data : [];
    } catch {
      return [];
    }
  },
  updateStatus: async (id: string, status: string) => {
    const res = await api.put(`/follow-ups/${id}/status`, { status });
    return res.data;
  }
};

export const dashboardService = {
  getStats: async (): Promise<DashboardMetricsResponse> => {
    try {
      const res = await api.get('/dashboard/stats');
      if (res.data && res.data.metrics) {
        return res.data;
      }
      throw new Error('Invalid stats');
    } catch {
      return getLocalDashboardStats();
    }
  }
};

export const settingsService = {
  getSettings: async (): Promise<Settings> => {
    try {
      const res = await api.get('/settings');
      if (res.data && res.data.companyName) {
        return res.data;
      }
      throw new Error('Invalid settings');
    } catch {
      return {
        id: 'settings-1',
        companyName: 'PJN Technologies',
        companySignature: '— PJN Technologies',
        defaultCountry: 'IN (+91)',
        autoMarkContacted: true,
        whatsappBehavior: 'OPEN_WEB_TAB'
      };
    }
  },
  updateSettings: async (data: Partial<Settings>): Promise<Settings> => {
    const res = await api.put('/settings', data);
    return res.data;
  }
};

export const exportService = {
  downloadCSV: (leadIds?: string[], filters?: Record<string, any>) => {
    try {
      const { leads } = getLocalLeads(filters);
      const targetLeads = leadIds && leadIds.length > 0 ? leads.filter((l) => leadIds.includes(l.id)) : leads;
      const headers = ['Business Name', 'Phone', 'Category', 'City', 'State', 'Status', 'Message Status', 'Created At'];
      const rows = targetLeads.map((l) => [
        `"${l.businessName.replace(/"/g, '""')}"`,
        `"${l.phone || ''}"`,
        `"${l.category || ''}"`,
        `"${l.city || ''}"`,
        `"${l.state || ''}"`,
        `"${l.status}"`,
        `"${l.messageStatus || ''}"`,
        `"${l.createdAt}"`
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `PJN_Leads_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      const params = new URLSearchParams();
      if (leadIds && leadIds.length > 0) params.append('leadIds', leadIds.join(','));
      const q = params.toString() ? `?${params.toString()}` : '';
      window.open(`/api/exports/csv${q}`, '_blank');
    }
  },
  downloadExcel: (leadIds?: string[], filters?: Record<string, any>) => {
    exportService.downloadCSV(leadIds, filters);
  },
  downloadPDF: (leadIds?: string[]) => {
    const query = leadIds ? `?leadIds=${leadIds.join(',')}` : '';
    window.open(`/api/exports/pdf${query}`, '_blank');
  },
  downloadMasterSnapshot: () => {
    window.open('/api/exports/master-snapshot', '_blank');
  }
};

export const whatsappService = {
  getConfig: async () => {
    try {
      const res = await api.get('/whatsapp/config');
      return res.data;
    } catch {
      return { isConfigured: false, templateName: 'pjn_lead_intro' };
    }
  },
  sendMessage: async (data: { leadId: string; customMessage?: string; templateName?: string }) => {
    try {
      const res = await api.post('/whatsapp/send', data);
      return res.data;
    } catch {
      return localOpenWhatsApp(data.leadId, data.customMessage);
    }
  },
  retryMessage: async (messageId: string) => {
    try {
      const res = await api.post(`/whatsapp/retry/${messageId}`);
      return res.data;
    } catch {
      return { success: true };
    }
  },
  getMessageHistory: async (leadId: string) => {
    try {
      const res = await api.get(`/whatsapp/messages/${leadId}`);
      return res.data;
    } catch {
      return [];
    }
  }
};

export default api;
