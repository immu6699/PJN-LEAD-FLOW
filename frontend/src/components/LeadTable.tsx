import React from 'react';
import {
  Phone,
  MessageSquare,
  Eye,
  Calendar,
  Edit,
  Trash2,
  Star,
  CheckCircle2,
  Clock,
  AlertCircle,
  RotateCw,
  Send,
  Copy,
  Check
} from 'lucide-react';
import { Lead } from '../types';

interface LeadTableProps {
  leads: Lead[];
  selectedIds: string[];
  onToggleSelectAll: () => void;
  onToggleSelectLead: (id: string) => void;
  onOpenWhatsApp: (lead: Lead) => void;
  onPreviewMessage: (lead: Lead) => void;
  onEditLead: (lead: Lead) => void;
  onDeleteLead: (lead: Lead) => void;
  onScheduleFollowUp: (lead: Lead) => void;
  onRetryMessage?: (lead: Lead) => void;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  onSortChange?: (field: string) => void;
}

export const LeadTable: React.FC<LeadTableProps> = ({
  leads,
  selectedIds,
  onToggleSelectAll,
  onToggleSelectLead,
  onOpenWhatsApp,
  onPreviewMessage,
  onEditLead,
  onDeleteLead,
  onScheduleFollowUp,
  onRetryMessage,
  sortBy = 'createdAt',
  sortOrder = 'desc',
  onSortChange
}) => {
  const isAllSelected = leads.length > 0 && selectedIds.length === leads.length;
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const renderSortIndicator = (field: string) => {
    if (sortBy !== field) return <span className="text-slate-300 ml-1">↕</span>;
    return <span className="text-brand-600 font-bold ml-1">{sortOrder === 'asc' ? '↑' : '↓'}</span>;
  };

  const getMessageStatusBadge = (status?: string) => {
    const s = status || 'NOT_SENT';
    switch (s) {
      case 'SENT':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
            <CheckCircle2 className="w-3 h-3 text-blue-600" />
            Sent
          </span>
        );
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
            <CheckCircle2 className="w-3 h-3 text-indigo-600" />
            Delivered
          </span>
        );
      case 'READ':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Read
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
            <AlertCircle className="w-3 h-3 text-rose-600" />
            Failed
          </span>
        );
      case 'QUEUED':
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3 text-amber-600" />
            Queued
          </span>
        );
      case 'OPTED_OUT':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-300">
            Opted Out
          </span>
        );
      case 'MANUAL_SEND_REQUIRED':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
            Manual Send
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-500">
            Not Sent
          </span>
        );
    }
  };

  const getLeadStatusBadge = (status: string) => {
    switch (status) {
      case 'CONTACTED':
        return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">Contacted</span>;
      case 'WHATSAPP_OPENED':
        return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-300">WA Opened</span>;
      case 'FOLLOW_UP':
        return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">Follow-Up</span>;
      case 'INTERESTED':
        return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-300">Interested</span>;
      case 'CONVERTED':
        return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-900 border border-green-400 font-extrabold">Converted</span>;
      case 'NOT_INTERESTED':
        return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">Not Interested</span>;
      default:
        return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300">Pending</span>;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
      <div className="overflow-x-auto min-h-[400px]">
        <table className="w-full text-left border-collapse text-slate-800 whitespace-nowrap">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 select-none">
              <th className="py-3 px-3 w-10 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  className="rounded border-slate-300 text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                />
              </th>
              <th className="py-3 px-3 text-center">#</th>
              <th className="py-3 px-3 font-mono">Lead ID</th>
              <th
                onClick={() => onSortChange && onSortChange('businessName')}
                className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition-colors"
              >
                Business Name {renderSortIndicator('businessName')}
              </th>
              <th className="py-3 px-3">Contact Person</th>
              <th className="py-3 px-3">Phone Number</th>
              <th className="py-3 px-3">Email Address</th>
              <th className="py-3 px-3">Category</th>
              <th className="py-3 px-3">City</th>
              <th className="py-3 px-3">Lead Source</th>
              <th
                onClick={() => onSortChange && onSortChange('status')}
                className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition-colors"
              >
                Lead Status {renderSortIndicator('status')}
              </th>
              <th
                onClick={() => onSortChange && onSortChange('messageStatus')}
                className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition-colors"
              >
                WhatsApp Status {renderSortIndicator('messageStatus')}
              </th>
              <th
                onClick={() => onSortChange && onSortChange('contactedAt')}
                className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition-colors"
              >
                Last Contacted {renderSortIndicator('contactedAt')}
              </th>
              <th
                onClick={() => onSortChange && onSortChange('followUpDate')}
                className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition-colors"
              >
                Follow-up Date {renderSortIndicator('followUpDate')}
              </th>
              <th
                onClick={() => onSortChange && onSortChange('createdAt')}
                className="py-3 px-3 cursor-pointer hover:bg-slate-100 transition-colors"
              >
                Created Date {renderSortIndicator('createdAt')}
              </th>
              <th className="py-3 px-3 max-w-xs">Notes</th>
              <th className="py-3 px-4 text-right sticky right-0 bg-slate-50 z-10 border-l border-slate-200">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
            {leads.length === 0 ? (
              <tr>
                <td colSpan={17} className="py-16 text-center text-slate-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <AlertCircle className="w-8 h-8 text-slate-300" />
                    <p className="font-semibold text-sm">No matching lead records found</p>
                    <p className="text-xs text-slate-400">Try adjusting your filters or search keywords.</p>
                  </div>
                </td>
              </tr>
            ) : (
              leads.map((lead, idx) => {
                const isSelected = selectedIds.includes(lead.id);
                return (
                  <tr
                    key={lead.id}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      isSelected ? 'bg-brand-50/40' : idx % 2 === 1 ? 'bg-slate-50/30' : 'bg-white'
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3 px-3 sticky left-0 bg-inherit z-10 border-r border-slate-100">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectLead(lead.id)}
                        className="rounded border-slate-300 text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                      />
                    </td>

                    {/* Serial # */}
                    <td className="py-3 px-3 text-center text-slate-400 font-mono text-[11px]">
                      {idx + 1}
                    </td>

                    {/* Lead ID */}
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => handleCopyId(lead.id)}
                        className="font-mono text-[11px] text-slate-500 hover:text-brand-600 flex items-center gap-1 group"
                        title="Click to copy full Lead ID"
                      >
                        <span>{lead.id.slice(0, 8)}...</span>
                        {copiedId === lead.id ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                        )}
                      </button>
                    </td>

                    {/* Business Name */}
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{lead.businessName}</span>
                        {lead.rating && lead.rating > 0 && (
                          <span className="flex items-center text-[10px] text-amber-600 font-semibold bg-amber-50 px-1.5 py-0.2 rounded">
                            ★ {lead.rating.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Contact Person */}
                    <td className="py-3 px-3 text-slate-600">
                      {lead.contactPerson || <span className="text-slate-300">—</span>}
                    </td>

                    {/* Phone Number */}
                    <td className="py-3 px-3">
                      {lead.normalizedPhone ? (
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(lead)}
                          className="font-semibold text-slate-800 hover:text-emerald-600 flex items-center gap-1.5 transition-colors"
                        >
                          <Phone className="w-3 h-3 text-emerald-600" />
                          <span>{lead.phone || lead.normalizedPhone}</span>
                        </button>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Email */}
                    <td className="py-3 px-3 text-slate-600">
                      {lead.email ? (
                        <a href={`mailto:${lead.email}`} className="hover:text-brand-600 hover:underline">
                          {lead.email}
                        </a>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Category */}
                    <td className="py-3 px-3">
                      <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded text-[11px]">
                        {lead.category || 'General'}
                      </span>
                    </td>

                    {/* City */}
                    <td className="py-3 px-3 text-slate-600">
                      {lead.city || <span className="text-slate-300">—</span>}
                    </td>

                    {/* Source */}
                    <td className="py-3 px-3 text-slate-600 text-[11px]">
                      {lead.source || 'Manual Entry'}
                    </td>

                    {/* Lead Status */}
                    <td className="py-3 px-3">
                      {getLeadStatusBadge(lead.status)}
                    </td>

                    {/* WhatsApp Status */}
                    <td className="py-3 px-3">
                      {getMessageStatusBadge(lead.messageStatus)}
                    </td>

                    {/* Last Contacted */}
                    <td className="py-3 px-3 text-slate-500 text-[11px]">
                      {lead.contactedAt ? new Date(lead.contactedAt).toLocaleDateString() : <span className="text-slate-300">—</span>}
                    </td>

                    {/* Follow-up Date */}
                    <td className="py-3 px-3 text-slate-500 text-[11px]">
                      {lead.followUpDate ? (
                        <span className="font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                          {new Date(lead.followUpDate).toLocaleDateString()}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Created Date */}
                    <td className="py-3 px-3 text-slate-400 text-[11px]">
                      {lead.createdAt ? new Date(lead.createdAt).toLocaleDateString() : '—'}
                    </td>

                    {/* Notes */}
                    <td className="py-3 px-3 max-w-[200px] truncate text-slate-500 text-[11px]" title={lead.notes || ''}>
                      {lead.notes || <span className="text-slate-300">—</span>}
                    </td>

                    {/* Actions (Sticky Right) */}
                    <td className="py-3 px-4 text-right sticky right-0 bg-inherit z-10 border-l border-slate-100">
                      <div className="flex items-center justify-end gap-1">
                        {/* WhatsApp Outreach */}
                        <button
                          type="button"
                          onClick={() => onOpenWhatsApp(lead)}
                          className="p-1.5 hover:bg-emerald-50 text-emerald-600 hover:text-emerald-700 rounded-lg transition-colors"
                          title="Send / Open WhatsApp Outreach"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>

                        {/* Retry Failed Message (Phase 6) */}
                        {lead.messageStatus === 'FAILED' && onRetryMessage && (
                          <button
                            type="button"
                            onClick={() => onRetryMessage(lead)}
                            className="p-1.5 hover:bg-rose-50 text-rose-600 hover:text-rose-700 rounded-lg transition-colors"
                            title="Retry Failed WhatsApp Message"
                          >
                            <RotateCw className="w-4 h-4" />
                          </button>
                        )}

                        {/* Follow-up */}
                        <button
                          type="button"
                          onClick={() => onScheduleFollowUp(lead)}
                          className="p-1.5 hover:bg-amber-50 text-amber-600 hover:text-amber-700 rounded-lg transition-colors"
                          title="Schedule Follow-up"
                        >
                          <Calendar className="w-4 h-4" />
                        </button>

                        {/* Edit */}
                        <button
                          type="button"
                          onClick={() => onEditLead(lead)}
                          className="p-1.5 hover:bg-blue-50 text-blue-600 hover:text-blue-700 rounded-lg transition-colors"
                          title="Edit Lead Details"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => onDeleteLead(lead)}
                          className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                          title="Delete Lead Record"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
