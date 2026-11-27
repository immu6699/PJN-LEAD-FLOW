import React, { useState } from 'react';
import {
  X,
  Building2,
  Phone,
  MessageSquare,
  AlertTriangle,
  Send,
  Sparkles
} from 'lucide-react';
import { leadsService } from '../services/api';
import { useToast } from '../context/ToastContext';
import { buildWhatsAppUrl } from '../utils/whatsapp';

interface ManualLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLeadAdded: () => void;
}

export const ManualLeadModal: React.FC<ManualLeadModalProps> = ({
  isOpen,
  onClose,
  onLeadAdded
}) => {
  const { showToast } = useToast();

  const [formData, setFormData] = useState({
    businessName: '',
    phone: '',
    country: 'IN (+91)'
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent, allowDuplicateOverride = false) => {
    e.preventDefault();

    // 1. Mandatory Business Name validation
    if (!formData.businessName.trim()) {
      showToast('Please enter the Business Name', 'error');
      return;
    }

    // 2. Mandatory Phone validation
    if (!formData.phone.trim()) {
      showToast('Please enter the Phone Number', 'error');
      return;
    }

    try {
      setIsSubmitting(true);
      setDuplicateWarning(null);

      const res = await leadsService.createLead({
        businessName: formData.businessName.trim(),
        phone: formData.phone.trim(),
        country: formData.country,
        consentGiven: true,
        sendWhatsAppImmediately: true,
        allowDuplicate: allowDuplicateOverride
      });

      const leadName = res?.lead?.businessName || formData.businessName;

      // Automatically open WhatsApp outreach chat with pre-filled message
      let whatsappTargetUrl = res?.whatsAppResult?.clickToChatUrl;
      if (!whatsappTargetUrl && (res?.lead?.normalizedWhatsApp || res?.lead?.normalizedPhone)) {
        const phone = res.lead.normalizedWhatsApp || res.lead.normalizedPhone;
        const defaultMsg = `Hello ${leadName},\n\nGreetings from PJN Technologies!\n\nWe provide professional website development, software development, CRM solutions, and business automation services.\n\nWe would love to understand your business requirements and explore how our solutions can support your business growth.\n\nVisit our website: https://pjntech.com/\n\nThank you,\nPJN Technologies`;
        whatsappTargetUrl = buildWhatsAppUrl(phone, defaultMsg);
      }

      if (whatsappTargetUrl) {
        const waWin = window.open(whatsappTargetUrl, '_blank');
        if (!waWin || waWin.closed || typeof waWin.closed === 'undefined') {
          // If popup blocker blocked the new tab, redirect directly
          window.location.href = whatsappTargetUrl;
        }
        showToast(`Lead '${leadName}' created & WhatsApp opened!`, 'success');
      } else {
        showToast(`Lead '${leadName}' created successfully.`, 'success');
      }

      // Reset form and close modal
      setFormData({ businessName: '', phone: '', country: 'IN (+91)' });
      onLeadAdded();
      onClose();
    } catch (err: any) {
      if (err.response?.status === 409) {
        setDuplicateWarning(err.response?.data?.error || 'A lead with this phone number or name already exists.');
      } else {
        showToast(err.response?.data?.error || 'Failed to save lead to database', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-slate-50 to-emerald-50/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold shadow-xs">
              <MessageSquare className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Create New Lead</h2>
              <p className="text-xs text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 inline" />
                Auto-sends WhatsApp message immediately
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Duplicate Warning Alert */}
        {duplicateWarning && (
          <div className="mx-6 mt-4 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 text-xs">
              <p className="font-bold text-amber-900 mb-1">Duplicate Lead Detected</p>
              <p className="text-amber-800 leading-relaxed mb-3">{duplicateWarning}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={(e) => handleSubmit(e, true)}
                  disabled={isSubmitting}
                  className="px-3 py-1.5 bg-amber-600 text-white font-bold rounded-lg hover:bg-amber-700 transition-colors shadow-xs"
                >
                  Create & Send Anyway
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateWarning(null)}
                  className="px-3 py-1.5 border border-amber-300 text-amber-800 font-medium rounded-lg hover:bg-amber-100 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Minimal 2-Field Form */}
        <form onSubmit={(e) => handleSubmit(e, false)} className="p-6 space-y-5 text-slate-800">
          {/* 1. BUSINESS NAME (MANDATORY) */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-brand-600" />
              Business Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g. Apex Construction or Grand Spice Restaurant"
              value={formData.businessName}
              onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-semibold focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all shadow-xs"
            />
          </div>

          {/* 2. PHONE NUMBER WITH COUNTRY PREFIX (MANDATORY) */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-emerald-600" />
              Phone Number <span className="text-red-500">*</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <select
                  value={formData.country}
                  onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  className="w-full px-3 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold text-slate-700 focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                >
                  <option value="IN (+91)">🇮🇳 India (+91)</option>
                  <option value="AE (+971)">🇦🇪 UAE (+971)</option>
                  <option value="US (+1)">🇺🇸 USA (+1)</option>
                  <option value="GB (+44)">🇬🇧 UK (+44)</option>
                  <option value="SA (+966)">🇸🇦 Saudi (+966)</option>
                  <option value="QA (+974)">🇶🇦 Qatar (+974)</option>
                  <option value="SG (+65)">🇸🇬 Singapore (+65)</option>
                  <option value="AU (+61)">🇦🇺 Australia (+61)</option>
                  <option value="CA (+1)">🇨🇦 Canada (+1)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <input
                  type="text"
                  required
                  placeholder="e.g. 98765 43210"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-semibold focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all shadow-xs"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 font-medium mt-1.5">
              WhatsApp message will be sent to this number automatically upon creation.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-2xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-2 py-3 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-black shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>Saving & Sending...</>
              ) : (
                <>
                  <Send className="w-4 h-4 fill-white text-white" />
                  Save Lead & Send WhatsApp
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
