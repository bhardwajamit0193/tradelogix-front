import React, { useState } from 'react';
import { formatIndianPhone, toStoredIndianPhone } from '../../utils/phone.js';
import {
  Mail,
  Phone,
  MapPin,
  Clock,
  Building2,
  FileText,
  ShieldCheck,
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Truck,
  Receipt,
  Users,
  Warehouse,
  Sparkles,
  ArrowRight,
  Send,
  HelpCircle,
} from 'lucide-react';
import { getPlatformName } from '../../utils/brand.js';

export default function ContactHubView({
  departmentConfig = null,
  platformSettings = null,
} = {}) {
  const [copiedKey, setCopiedKey] = useState(null);

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey(null);
    }, 2500);
  };

  const salesConfig = departmentConfig?.sales || {};
  const onboardingConfig = departmentConfig?.onboarding || {};
  const accountsConfig = departmentConfig?.accounts || {};
  const logisticsConfig = departmentConfig?.logistics || {};

  const getTiming = (cfg) => {
    if (!cfg) return '';
    if (cfg.hours !== undefined) return cfg.hours;
    if (cfg.timing !== undefined) return cfg.timing;
    return '';
  };

  // Department cards show only what the admin saved — empty fields are hidden, never replaced with placeholder copy
  const departments = [
    {
      id: 'sales',
      title: salesConfig.title || '',
      tag: salesConfig.tag || '',
      icon: Sparkles,
      color: 'from-brand-600 to-indigo-600',
      badgeBg: 'bg-brand-50 text-brand-700 border-brand-200',
      description: salesConfig.description || salesConfig.desc || '',
      email: salesConfig.email || '',
      phone: salesConfig.phone || '',
      timing: getTiming(salesConfig),
      actionLabel: salesConfig.actionLabel ?? 'Email Sales Desk',
      actionHref: `mailto:${salesConfig.email}?subject=B2B%20Wholesale%20Inquiry%20-%20${encodeURIComponent(getPlatformName())}`,
      whatsapp: salesConfig.whatsapp || '',
    },
    {
      id: 'onboarding',
      title: onboardingConfig.title || '',
      tag: onboardingConfig.tag || '',
      icon: Users,
      color: 'from-purple-600 to-indigo-600',
      badgeBg: 'bg-purple-50 text-purple-700 border-purple-200',
      description: onboardingConfig.description || onboardingConfig.desc || '',
      email: onboardingConfig.email || '',
      phone: onboardingConfig.phone || '',
      timing: getTiming(onboardingConfig),
      actionLabel: onboardingConfig.actionLabel ?? 'Contact Onboarding',
      actionHref: `mailto:${onboardingConfig.email}?subject=B2B%20Customer%20Onboarding%20Help`,
      whatsapp: onboardingConfig.whatsapp || '',
    },
    {
      id: 'accounts',
      title: accountsConfig.title || '',
      tag: accountsConfig.tag || '',
      icon: Receipt,
      color: 'from-emerald-600 to-teal-600',
      badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      description: accountsConfig.description || accountsConfig.desc || '',
      email: accountsConfig.email || '',
      phone: accountsConfig.phone || '',
      timing: getTiming(accountsConfig),
      actionLabel: accountsConfig.actionLabel ?? 'Email Accounts Desk',
      actionHref: `mailto:${accountsConfig.email}?subject=GST%20Invoice%20%2F%20Payment%20Reconciliation`,
      whatsapp: accountsConfig.whatsapp || '',
    },
    {
      id: 'logistics',
      title: logisticsConfig.title || '',
      tag: logisticsConfig.tag || '',
      icon: Truck,
      color: 'from-sky-600 to-blue-600',
      badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
      description: logisticsConfig.description || logisticsConfig.desc || '',
      email: logisticsConfig.email || '',
      phone: logisticsConfig.phone || '',
      timing: getTiming(logisticsConfig),
      actionLabel: logisticsConfig.actionLabel ?? 'Track Shipment Desk',
      actionHref: `mailto:${logisticsConfig.email}?subject=Logistics%20%26%20AWB%20Dispatch%20Query`,
      whatsapp: logisticsConfig.whatsapp || '',
    },
  ].filter((dept) => dept.title || dept.description || dept.email || dept.phone);

  // Company details come only from admin Platform Settings; blank values are hidden
  const fullAddress = platformSettings?.companyAddress || '';
  const companyName = platformSettings?.companyName || '';
  const gstin = platformSettings?.gstin || '';
  const pan = platformSettings?.panNumber || '';
  const cin = platformSettings?.cinNumber || '';
  const warehouse = platformSettings?.warehouseLocation || '';

  return (
    <div className="space-y-12 sm:space-y-16">
      {/* 4 Specialized Department Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
        {departments.map((dept) => {
          const IconComponent = dept.icon;
          return (
            <div
              key={dept.id}
              className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-md transition-all space-y-6 flex flex-col justify-between group hover:border-slate-300 relative overflow-hidden"
            >
              <div className="space-y-4">
                {/* Header with Icon & Tag */}
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    <IconComponent className="w-6 h-6 text-brand-300" />
                  </div>
                  {dept.tag && (
                    <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${dept.badgeBg}`}>
                      {dept.tag}
                    </span>
                  )}
                </div>

                {/* Title & Description */}
                <div className="space-y-1.5">
                  {dept.title && (
                    <h3 className="font-display font-bold text-xl text-slate-900 group-hover:text-brand-600 transition-colors">
                      {dept.title}
                    </h3>
                  )}
                  {dept.description && (
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {dept.description}
                    </p>
                  )}
                </div>

                {/* Contact Data Points */}
                <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                  {/* Email */}
                  {dept.email && dept.email.trim() !== '' && (
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors">
                      <div className="flex items-center gap-2 text-slate-700 font-medium">
                        <Mail className="w-4 h-4 text-brand-600 shrink-0" />
                        <span>{dept.email}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(dept.email, `${dept.id}-email`)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-800 transition-colors cursor-pointer"
                        title="Copy Email"
                      >
                        {copiedKey === `${dept.id}-email` ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}

                  {/* Phone */}
                  {dept.phone && dept.phone.trim() !== '' && (
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors">
                      <div className="flex items-center gap-2 text-slate-700 font-medium">
                        <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{formatIndianPhone(dept.phone)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(formatIndianPhone(dept.phone), `${dept.id}-phone`)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-800 transition-colors cursor-pointer"
                        title="Copy Phone"
                      >
                        {copiedKey === `${dept.id}-phone` ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}

                  {/* Timing / Operating Hours / TAT */}
                  {dept.timing && dept.timing.trim() !== '' && (
                    <div className="flex items-center gap-2 text-slate-400 text-[11px] px-1 pt-1">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{dept.timing}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons Bar */}
              {((dept.email && dept.actionLabel) || dept.whatsapp) && (
              <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
                {dept.email && dept.actionLabel && (
                  <a
                    href={dept.actionHref}
                    className="flex-1 py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-display font-bold text-xs shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{dept.actionLabel}</span>
                  </a>
                )}

                {dept.whatsapp && (
                  <a
                    href={`https://wa.me/${toStoredIndianPhone(dept.whatsapp)}?text=${encodeURIComponent(`Hello${platformSettings?.companyName ? ` ${platformSettings.companyName}` : ''} team, I have an inquiry.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-all flex items-center justify-center shrink-0"
                    title="Chat on WhatsApp"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                )}
              </div>
              )}
            </div>
          );
        })}
      </div>

    

    
    </div>
  );
}
