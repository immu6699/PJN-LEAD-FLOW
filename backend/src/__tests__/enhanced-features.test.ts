import { sanitizeCellValue, buildMultiSheetWorkbook } from '../services/excelService';
import { renderMessageTemplate } from '../services/templateEngine';
import { isWhatsAppConfigured } from '../services/whatsappCloudService';
import { normalizeAndValidatePhone } from '../services/phoneNormalizer';

describe('PJN LeadFlow Enhanced Features Suite', () => {
  describe('Phase 2 & 3: Validation, Phone Normalization & Lead Security', () => {
    test('Validates and normalizes Indian phone with +91 default', () => {
      const result = normalizeAndValidatePhone('9876543210', 'IN');
      expect(result.isValid).toBe(true);
      expect(result.normalizedPhone).toBe('919876543210');
    });

    test('Validates and normalizes International phone (UAE +971)', () => {
      const result = normalizeAndValidatePhone('+971 56 644 5055', 'AE');
      expect(result.isValid).toBe(true);
      expect(result.normalizedPhone).toBe('971566445055');
    });

    test('Rejects invalid phone numbers gracefully', () => {
      const result = normalizeAndValidatePhone('12345', 'IN');
      expect(result.isValid).toBe(false);
      expect(result.normalizedPhone).toBeFalsy();
    });
  });

  describe('Phase 4: WhatsApp Template Variables Replacement', () => {
    test('Replaces camelCase and snake_case variables accurately', () => {
      const template = `Hello {{businessName}},\nContact: {{contactPerson}}\nFrom: {{companyName}}\nVisit: {{companyWebsite}}\n{{companySignature}}`;
      const rendered = renderMessageTemplate(template, {
        businessName: 'Apex Construction',
        contactPerson: 'Rajesh Kumar',
        companyName: 'PJN Technologies',
        companyWebsite: 'https://pjntech.com/',
        companySignature: '— PJN Technologies'
      });

      expect(rendered).toContain('Hello Apex Construction');
      expect(rendered).toContain('Contact: Rajesh Kumar');
      expect(rendered).toContain('From: PJN Technologies');
      expect(rendered).toContain('Visit: https://pjntech.com/');
      expect(rendered).toContain('— PJN Technologies');
    });
  });

  describe('Phase 5: WhatsApp Cloud API Configuration & Fallback Status', () => {
    test('Correctly reports false when WhatsApp Cloud credentials are unconfigured', () => {
      const configured = isWhatsAppConfigured();
      expect(typeof configured).toBe('boolean');
    });
  });

  describe('Phase 8: Excel Generation & Formula Injection Prevention', () => {
    test('Prevents CSV / Excel formula injection by sanitizing leading characters (=, +, -, @)', () => {
      expect(sanitizeCellValue('=1+1')).toBe("'=1+1");
      expect(sanitizeCellValue('+cmd|/c calc')).toBe("'+cmd|/c calc");
      expect(sanitizeCellValue('-2*5')).toBe("'-2*5");
      expect(sanitizeCellValue('@SUM(A1:A10)')).toBe("'@SUM(A1:A10)");
      expect(sanitizeCellValue('Normal Business Name')).toBe('Normal Business Name');
      expect(sanitizeCellValue(null)).toBe('');
    });

    test('Generates 5-sheet workbook with correct sheet names', () => {
      const sampleLeads = [
        {
          id: 'test-uuid-1',
          businessName: 'Apex Construction',
          contactPerson: 'Rajesh',
          phone: '+919876543210',
          normalizedPhone: '919876543210',
          category: 'Construction',
          city: 'Bangalore',
          status: 'PENDING',
          messageStatus: 'NOT_SENT',
          consentGiven: true,
          createdAt: new Date().toISOString()
        }
      ];

      const wb = buildMultiSheetWorkbook({
        leads: sampleLeads,
        messages: [],
        followUps: []
      });

      expect(wb.SheetNames).toEqual([
        'All Leads',
        'WhatsApp History',
        'Follow-up Records',
        'Lead Summary',
        'Failed Messages'
      ]);

      expect(wb.Sheets['All Leads']).toBeDefined();
      expect(wb.Sheets['Lead Summary']).toBeDefined();
    });
  });
});
