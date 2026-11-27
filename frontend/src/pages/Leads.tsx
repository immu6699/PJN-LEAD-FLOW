import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutGrid,
  List,
  Search,
  Filter,
  Plus,
  Download,
  Trash2,
  CheckCircle2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  FileSpreadsheet,
  FileText,
  Database,
  Calendar,
  ChevronDown
} from 'lucide-react';
import { leadsService, exportService, whatsappService } from '../services/api';
import { Lead } from '../types';
import { buildWhatsAppUrl, renderTemplate } from '../utils/whatsapp';
import { LeadCard } from '../components/LeadCard';
import { LeadTable } from '../components/LeadTable';
import { ManualLeadModal } from '../components/ManualLeadModal';
import { EditLeadModal } from '../components/EditLeadModal';
import { FollowUpModal } from '../components/FollowUpModal';
import { ContactHistoryModal } from '../components/ContactHistoryModal';
import { useToast } from '../context/ToastContext';

export const Leads: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'ALL');
  const [messageStatusFilter, setMessageStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');

  // Sorting & Pagination
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLeads, setTotalLeads] = useState(0);
  const [filterOptions, setFilterOptions] = useState<{
    categories: any[];
    cities: any[];
    statuses?: any[];
    messageStatuses?: any[];
  }>({
    categories: [],
    cities: []
  });

  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [followUpLead, setFollowUpLead] = useState<Lead | null>(null);
  const [historyLead, setHistoryLead] = useState<Lead | null>(null);

  const fetchLeads = async () => {
    try {
      setLoading(true);

      const params: Record<string, any> = {
        search: searchTerm,
        category: categoryFilter,
        city: cityFilter,
        status: statusFilter,
        messageStatus: messageStatusFilter,
        sortBy,
        sortOrder,
        page,
        limit
      };

      if (dateFilter === 'TODAY') {
        params.todayOnly = 'true';
      } else if (dateFilter === 'LAST_7_DAYS') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        params.startDate = d.toISOString();
      } else if (dateFilter === 'LAST_30_DAYS') {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        params.startDate = d.toISOString();
      }

      const res = await leadsService.getLeads(params);
      setLeads(res.leads);
      setTotalPages(res.pagination.totalPages);
      setTotalLeads(res.pagination.total);
      setFilterOptions(res.filterOptions);
    } catch (err) {
      showToast('Failed to load lead database', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, [searchTerm, categoryFilter, cityFilter, statusFilter, messageStatusFilter, dateFilter, sortBy, sortOrder, page, limit]);

  const handleSortChange = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  const handleOpenWhatsApp = (lead: Lead) => {
    if (!lead.normalizedWhatsApp && !lead.normalizedPhone) {
      showToast('No phone number recorded for this lead.', 'error');
      return;
    }

    const defaultTemplate = `Hello {{business_name}},\n\nGreetings from PJN Technologies!\n\nWe provide professional website development, software development, CRM solutions, and business automation services.\n\nWe would love to understand your business requirements and explore how our solutions can support your business growth.\n\nVisit our website: https://pjntech.com/\n\nThank you,\nPJN Technologies`;
    const message = renderTemplate(defaultTemplate, lead);
    const targetPhone = lead.normalizedWhatsApp || lead.normalizedPhone || '';
    const url = buildWhatsAppUrl(targetPhone, message);
    const waWin = window.open(url, '_blank');
    if (!waWin || waWin.closed || typeof waWin.closed === 'undefined') {
      window.location.href = url;
    }
    showToast(`WhatsApp Click-to-Chat opened for ${lead.businessName}.`);
  };

  const handleRetryMessage = async (lead: Lead) => {
    const latestMsg = lead.whatsappMessages?.[0];
    if (latestMsg) {
      try {
        showToast(`Retrying WhatsApp message to ${lead.businessName}...`);
        await whatsappService.retryMessage(latestMsg.id);
        showToast(`WhatsApp message retry submitted for ${lead.businessName}.`, 'success');
        fetchLeads();
      } catch (err: any) {
        showToast(err.response?.data?.error || 'Retry failed', 'error');
      }
    } else {
      handleOpenWhatsApp(lead);
    }
  };

  const handlePreviewMessage = (_lead: Lead) => {
    navigate(`/outreach`);
  };

  const handleDeleteLead = async (lead: Lead) => {
    if (window.confirm(`Are you sure you want to permanently delete lead '${lead.businessName}'? This action cannot be undone.`)) {
      try {
        await leadsService.deleteLead(lead.id);
        showToast(`Lead '${lead.businessName}' deleted from SQLite database.`);
        fetchLeads();
      } catch (err) {
        showToast('Failed to delete lead', 'error');
      }
    }
  };

  const handleBulkStatus = async (newStatus: string) => {
    if (selectedIds.length === 0) return;
    try {
      await leadsService.bulkUpdateStatus(selectedIds, newStatus);
      showToast(`Updated status to ${newStatus} for ${selectedIds.length} leads.`);
      setSelectedIds([]);
      fetchLeads();
    } catch (err) {
      showToast('Bulk status update failed', 'error');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (window.confirm(`Permanently delete ${selectedIds.length} selected leads from SQLite?`)) {
      try {
        await leadsService.bulkDeleteLeads(selectedIds);
        showToast(`Deleted ${selectedIds.length} leads.`);
        setSelectedIds([]);
        fetchLeads();
      } catch (err) {
        showToast('Bulk delete failed', 'error');
      }
    }
  };

  return (
    <div className="p-6 space-y-5 max-w-full mx-auto">
      {/* Header & Controls Bar */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs flex flex-col gap-4">
        {/* Row 1: Search + Quick Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-lg">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search Business Name, Contact Person, Phone, Email, City..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-medium focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>

          <div className="flex items-center gap-2.5">
            {/* Export Dropdown Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-2xl text-xs font-bold text-slate-700 flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>Export Reports</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isExportMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-30 animate-in fade-in slide-in-from-top-2 text-xs font-medium"
                  onMouseLeave={() => setIsExportMenuOpen(false)}
                >
                  <div className="px-3 py-1.5 text-[10px] uppercase font-extrabold text-slate-400 tracking-wider">
                    Excel Workbooks (.xlsx)
                  </div>
                  <button
                    onClick={() => {
                      exportService.downloadExcel();
                      setIsExportMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>Export All Leads (Multi-Sheet)</span>
                  </button>
                  <button
                    onClick={() => {
                      exportService.downloadExcel(undefined, {
                        search: searchTerm,
                        category: categoryFilter,
                        city: cityFilter,
                        status: statusFilter,
                        messageStatus: messageStatusFilter
                      });
                      setIsExportMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                    <span>Export Current Filtered Leads</span>
                  </button>
                  <button
                    onClick={() => {
                      exportService.downloadExcel(undefined, { todayOnly: true });
                      setIsExportMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold"
                  >
                    <Calendar className="w-4 h-4 text-amber-600" />
                    <span>Export Today's Leads</span>
                  </button>
                  {selectedIds.length > 0 && (
                    <button
                      onClick={() => {
                        exportService.downloadExcel(selectedIds);
                        setIsExportMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-brand-700 font-bold bg-brand-50/50"
                    >
                      <CheckCircle2 className="w-4 h-4 text-brand-600" />
                      <span>Export Selected ({selectedIds.length})</span>
                    </button>
                  )}
                  <div className="my-1 border-t border-slate-100" />
                  <div className="px-3 py-1.5 text-[10px] uppercase font-extrabold text-slate-400 tracking-wider">
                    CSV & Snapshot Backups
                  </div>
                  <button
                    onClick={() => {
                      exportService.downloadCSV();
                      setIsExportMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 font-semibold"
                  >
                    <FileText className="w-4 h-4 text-slate-600" />
                    <span>Export as Standard CSV (.csv)</span>
                  </button>
                  <button
                    onClick={() => {
                      exportService.downloadMasterSnapshot();
                      setIsExportMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-purple-700 font-semibold"
                  >
                    <Database className="w-4 h-4 text-purple-600" />
                    <span>Download Master Backup Snapshot</span>
                  </button>
                </div>
              )}
            </div>

            {/* View Mode Toggle */}
            <div className="bg-slate-100 p-1 rounded-2xl flex items-center border border-slate-200">
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-xl transition-colors ${viewMode === 'table' ? 'bg-white text-brand-600 shadow-xs font-bold' : 'text-slate-500'
                  }`}
                title="Spreadsheet Table View"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-xl transition-colors ${viewMode === 'grid' ? 'bg-white text-brand-600 shadow-xs font-bold' : 'text-slate-500'
                  }`}
                title="Card Grid View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>

            {/* Add Lead Button */}
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl text-xs font-bold shadow-md shadow-brand-600/30 flex items-center gap-1.5 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add Lead</span>
            </button>
          </div>
        </div>

        {/* Row 2: Comprehensive Multi-Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 text-xs">
          {/* Category Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[11px] font-bold text-slate-500">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent border-0 font-semibold text-slate-800 text-xs focus:ring-0 p-0 cursor-pointer"
            >
              <option value="ALL">All Categories</option>
              {filterOptions.categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>
          </div>

          {/* City Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[11px] font-bold text-slate-500">City:</span>
            <select
              value={cityFilter}
              onChange={(e) => {
                setCityFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent border-0 font-semibold text-slate-800 text-xs focus:ring-0 p-0 cursor-pointer"
            >
              <option value="ALL">All Cities</option>
              {filterOptions.cities.map((ct) => (
                <option key={ct.name} value={ct.name}>
                  {ct.name} ({ct.count})
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[11px] font-bold text-slate-500">Lead Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent border-0 font-semibold text-slate-800 text-xs focus:ring-0 p-0 cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending (New)</option>
              <option value="WHATSAPP_OPENED">WhatsApp Opened</option>
              <option value="CONTACTED">Contacted</option>
              <option value="FOLLOW_UP">Follow-Up</option>
              <option value="INTERESTED">Interested</option>
              <option value="CONVERTED">Converted</option>
              <option value="NOT_INTERESTED">Not Interested</option>
            </select>
          </div>

          {/* WhatsApp Message Status Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[11px] font-bold text-slate-500">WhatsApp:</span>
            <select
              value={messageStatusFilter}
              onChange={(e) => {
                setMessageStatusFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent border-0 font-semibold text-slate-800 text-xs focus:ring-0 p-0 cursor-pointer"
            >
              <option value="ALL">All Message Statuses</option>
              <option value="NOT_SENT">Not Sent</option>
              <option value="SENT">Sent</option>
              <option value="DELIVERED">Delivered</option>
              <option value="READ">Read</option>
              <option value="FAILED">Failed</option>
              <option value="MANUAL_SEND_REQUIRED">Manual Send</option>
              <option value="OPTED_OUT">Opted Out</option>
            </select>
          </div>

          {/* Date Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <span className="text-[11px] font-bold text-slate-500">Date Range:</span>
            <select
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent border-0 font-semibold text-slate-800 text-xs focus:ring-0 p-0 cursor-pointer"
            >
              <option value="ALL">All Time</option>
              <option value="TODAY">Today Only</option>
              <option value="LAST_7_DAYS">Last 7 Days</option>
              <option value="LAST_30_DAYS">Last 30 Days</option>
            </select>
          </div>

          {/* Reset Filters */}
          {(searchTerm || categoryFilter !== 'ALL' || cityFilter !== 'ALL' || statusFilter !== 'ALL' || messageStatusFilter !== 'ALL' || dateFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setCategoryFilter('ALL');
                setCityFilter('ALL');
                setStatusFilter('ALL');
                setMessageStatusFilter('ALL');
                setDateFilter('ALL');
                setPage(1);
              }}
              className="text-[11px] text-brand-600 font-bold hover:underline px-2 py-1"
            >
              Reset Filters
            </button>
          )}

          <div className="ml-auto text-slate-500 font-medium text-[11px]">
            Showing <strong className="text-slate-800">{leads.length}</strong> of <strong className="text-slate-800">{totalLeads}</strong> leads in SQLite
          </div>
        </div>
      </div>

      {/* Bulk Action Banner */}
      {selectedIds.length > 0 && (
        <div className="bg-slate-900 text-white px-6 py-3.5 rounded-2xl flex items-center justify-between shadow-lg border border-slate-800 animate-slide-down">
          <span className="text-xs font-extrabold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-brand-400" />
            {selectedIds.length} Lead Records Selected
          </span>
          <div className="flex items-center gap-2 text-xs font-bold">
            <button
              onClick={() => handleBulkStatus('CONTACTED')}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-xs"
            >
              Mark Contacted
            </button>
            <button
              onClick={() => handleBulkStatus('INTERESTED')}
              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 rounded-xl shadow-xs"
            >
              Mark Interested
            </button>
            <button
              onClick={() => exportService.downloadExcel(selectedIds)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-xl flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export Excel</span>
            </button>
            <button
              onClick={() => exportService.downloadCSV(selectedIds)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-xl flex items-center gap-1"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={handleBulkDelete}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 rounded-xl flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Table / Grid View */}
      {loading ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-200">
          <RefreshCw className="w-8 h-8 animate-spin text-brand-600 mx-auto" />
          <p className="text-xs font-bold text-slate-500 mt-2">Connecting to SQLite and loading records...</p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {leads.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              onOpenWhatsApp={handleOpenWhatsApp}
              onPreviewMessage={handlePreviewMessage}
              onEditLead={(l) => setEditingLead(l)}
              onDeleteLead={handleDeleteLead}
              onScheduleFollowUp={(l) => setFollowUpLead(l)}
              onViewHistory={(l) => setHistoryLead(l)}
            />
          ))}
        </div>
      ) : (
        <LeadTable
          leads={leads}
          selectedIds={selectedIds}
          onToggleSelectAll={() =>
            setSelectedIds(selectedIds.length === leads.length ? [] : leads.map((l) => l.id))
          }
          onToggleSelectLead={(id) =>
            setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]))
          }
          onOpenWhatsApp={handleOpenWhatsApp}
          onPreviewMessage={handlePreviewMessage}
          onEditLead={(l) => setEditingLead(l)}
          onDeleteLead={handleDeleteLead}
          onScheduleFollowUp={(l) => setFollowUpLead(l)}
          onRetryMessage={handleRetryMessage}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
        />
      )}

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-white px-6 py-4 rounded-2xl border border-slate-200 text-xs font-bold text-slate-600">
          <div className="flex items-center gap-3">
            <span>
              Page {page} of {totalPages} ({totalLeads.toLocaleString()} Leads Total)
            </span>
            <div className="flex items-center gap-1.5 text-slate-400 font-normal">
              <span>Per page:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(parseInt(e.target.value, 10));
                  setPage(1);
                }}
                className="bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 py-1 px-2"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 bg-slate-100 rounded-lg text-slate-800">{page}</span>
            <button
              disabled={page === totalPages}
              onClick={() => setPage(page + 1)}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <ManualLeadModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onLeadAdded={fetchLeads}
      />
      <EditLeadModal
        lead={editingLead}
        isOpen={!!editingLead}
        onClose={() => setEditingLead(null)}
        onLeadUpdated={fetchLeads}
      />
      <FollowUpModal
        lead={followUpLead}
        isOpen={!!followUpLead}
        onClose={() => setFollowUpLead(null)}
        onFollowUpCreated={fetchLeads}
      />
      <ContactHistoryModal
        lead={historyLead}
        isOpen={!!historyLead}
        onClose={() => setHistoryLead(null)}
      />
    </div>
  );
};
