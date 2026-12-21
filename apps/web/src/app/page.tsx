'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Car,
  Check,
  ChevronDown,
  FileCheck2,
  HeartPulse,
  Home,
  Lock,
  Plane,
  ShieldCheck,
  Sparkles,
  Umbrella,
  Zap,
} from 'lucide-react';
import { ShieldLogo } from '@/components/ui/ShieldLogo';

const PRODUCTS = [
  {
    type: 'Health Insurance',
    code: 'HLT-PRIME',
    icon: HeartPulse,
    color: 'text-emerald-600 bg-emerald-50',
    fromPrice: '$40/mo',
    limit: 'Up to $1,000,000',
    summary: 'In-patient hospitalization, specialist consultations, diagnostics, and emergency care.',
  },
  {
    type: 'Vehicle Insurance',
    code: 'VEH-SHIELD',
    icon: Car,
    color: 'text-blue-600 bg-blue-50',
    fromPrice: '$30/mo',
    limit: 'Up to $500,000',
    summary: 'Collision, comprehensive theft, third-party liability, and 24/7 roadside dispatch.',
  },
  {
    type: 'Home Insurance',
    code: 'HOM-GUARD',
    icon: Home,
    color: 'text-amber-600 bg-amber-50',
    fromPrice: '$46/mo',
    limit: 'Up to $2,000,000',
    summary: 'Dwelling structure, personal property, fire, storm damage, and temporary housing.',
  },
  {
    type: 'Life Insurance',
    code: 'LIF-SECURE',
    icon: Umbrella,
    color: 'text-purple-600 bg-purple-50',
    fromPrice: '$25/mo',
    limit: 'Up to $2,000,000',
    summary: 'Guaranteed level-term protection with accidental death and terminal illness coverage.',
  },
  {
    type: 'Travel Insurance',
    code: 'TRV-GLOBAL',
    icon: Plane,
    color: 'text-sky-600 bg-sky-50',
    fromPrice: '$10/trip',
    limit: 'Up to $250,000',
    summary: 'Overseas medical emergencies, trip cancellation, baggage delay, and evacuation.',
  },
];

const FAQS = [
  {
    q: 'How are premiums calculated on InsureCore?',
    a: 'All quotes are computed server-side by our Python Decimal actuarial engine using versioned rating and eligibility rules—never in the browser.',
  },
  {
    q: 'How does InsureCore prevent duplicate claim approvals or payouts?',
    a: 'Claims transitions use PostgreSQL row-level locking (SELECT ... FOR UPDATE), unique settlement constraints per claim, and Idempotency-Key enforcement.',
  },
  {
    q: 'Are real payments or real identity documents processed here?',
    a: 'No. InsureCore uses synthetic customer records and clearly labeled sandbox integrations for payments, KYC, object storage, and notifications.',
  },
  {
    q: 'Can policyholders appeal a rejected claim?',
    a: 'Yes. Rejected claims can be formally appealed from the policyholder portal and reviewed by an authorized Claims Officer with full audit trail logging.',
  },
];

export default function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <ShieldLogo className="w-8 h-8" />
            <span className="text-xl font-bold tracking-tight text-[#102A43]">InsureCore</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#home" className="hover:text-[#102A43] transition-colors">
              Home
            </a>
            <a href="#products" className="hover:text-[#102A43] transition-colors">
              Insurance Products
            </a>
            <a href="#how-it-works" className="hover:text-[#102A43] transition-colors">
              How It Works
            </a>
            <a href="#claims-info" className="hover:text-[#102A43] transition-colors">
              Claims
            </a>
            <a href="#contact" className="hover:text-[#102A43] transition-colors">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 text-sm font-semibold text-[#102A43] hover:bg-slate-100 rounded-lg transition-colors"
            >
              Login
            </Link>
            <Link
              href="/quote"
              className="px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg shadow-sm transition-colors"
            >
              Get a Quote
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="home"
        className="relative overflow-hidden bg-gradient-to-br from-[#102A43] via-[#163A5C] to-[#1E4E79] text-white"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28 grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-blue-100">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              Enterprise Policy, Underwriting & Claims Platform
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Insurance Made Simple, Secure and Smart
            </h1>
            <p className="text-lg text-blue-100/90 max-w-xl leading-relaxed">
              Manage quotes, versioned policies, underwriting decisions, claims adjudication, and
              idempotent settlements in one unified, audit-ready platform.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <Link
                href="/quote"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#059669] hover:bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-950/30 transition-all"
              >
                Get a Quote
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#products"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold transition-all"
              >
                Explore Policies
              </a>
            </div>
            <div className="pt-4 flex flex-wrap items-center gap-6 text-xs text-blue-200">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-400" /> RBAC & Record-Level Security
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Decimal Precision Rating
              </span>
              <span className="flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-emerald-400" /> Atomic Claim Consistency
              </span>
            </div>
          </div>

          {/* Insurance Dashboard Preview Illustration */}
          <div className="relative">
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-white/15 pb-4">
                <div className="flex items-center gap-3">
                  <ShieldLogo className="w-9 h-9" />
                  <div>
                    <p className="text-sm font-semibold text-white">InsureCore Risk & Claims Hub</p>
                    <p className="text-xs text-blue-200">Rule Engine v2026.1.0 • Sandbox</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  99.98% Consistency
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white/10 rounded-xl p-4">
                  <p className="text-xs text-blue-200">Active Protection</p>
                  <p className="text-2xl font-bold mt-1">$150,000+</p>
                  <p className="text-xs text-emerald-300 mt-1">Instant Eligibility Check</p>
                </div>
                <div className="bg-white/10 rounded-xl p-4">
                  <p className="text-xs text-blue-200">Claim Turnaround</p>
                  <p className="text-2xl font-bold mt-1">&lt; 24 hrs</p>
                  <p className="text-xs text-blue-200 mt-1">Atomic Settlement Lock</p>
                </div>
              </div>
              <div className="bg-white/5 rounded-xl p-4 space-y-2.5 text-xs">
                <div className="flex justify-between text-blue-100">
                  <span>1. Quote & Python Rating Engine</span>
                  <span className="text-emerald-300 font-semibold">Verified</span>
                </div>
                <div className="flex justify-between text-blue-100">
                  <span>2. Underwriter Approval & Policy Version</span>
                  <span className="text-emerald-300 font-semibold">Immutable</span>
                </div>
                <div className="flex justify-between text-blue-100">
                  <span>3. Claims Review & Idempotent Payout</span>
                  <span className="text-emerald-300 font-semibold">Protected</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Products Section */}
      <section id="products" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-3xl font-bold text-[#102A43]">Comprehensive Insurance Products</h2>
          <p className="mt-3 text-slate-600">
            Transparent coverage limits, configurable deductibles, and real-time server-side premium
            breakdowns across five core lines.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {PRODUCTS.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.code}
                className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className={`p-3 rounded-xl ${p.color}`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                      {p.code}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#102A43]">{p.type}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{p.summary}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400">Starting from</p>
                    <p className="text-base font-bold text-[#102A43]">{p.fromPrice}</p>
                  </div>
                  <Link
                    href={`/quote?product=${p.code}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-blue-800"
                  >
                    Quote Now <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Coverage Comparison Table */}
      <section className="bg-white border-y border-slate-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-[#102A43] mb-8 text-center">
            Coverage Comparison Matrix
          </h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#102A43] text-white">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Feature</th>
                  <th className="px-5 py-3.5 font-semibold">Health</th>
                  <th className="px-5 py-3.5 font-semibold">Vehicle</th>
                  <th className="px-5 py-3.5 font-semibold">Home</th>
                  <th className="px-5 py-3.5 font-semibold">Life</th>
                  <th className="px-5 py-3.5 font-semibold">Travel</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-800">Max Coverage Limit</td>
                  <td className="px-5 py-3.5">$1,000,000</td>
                  <td className="px-5 py-3.5">$500,000</td>
                  <td className="px-5 py-3.5">$2,000,000</td>
                  <td className="px-5 py-3.5">$2,000,000</td>
                  <td className="px-5 py-3.5">$250,000</td>
                </tr>
                <tr className="bg-slate-50/60">
                  <td className="px-5 py-3.5 font-medium text-slate-800">Endorsements & Versioning</td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                </tr>
                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-800">Digital Claims & Appeals</td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                  <td className="px-5 py-3.5"><Check className="w-4 h-4 text-emerald-600" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* How It Works & Claims */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-3xl font-bold text-[#102A43]">How InsureCore Works</h2>
          <p className="mt-3 text-slate-600">
            End-to-end digital lifecycle with strict underwriting and claims consistency.
          </p>
        </div>

        <div id="claims-info" className="grid md:grid-cols-3 gap-8">
          {[
            {
              step: '01',
              title: 'Configure & Quote',
              desc: 'Select a product, customize coverage & deductible, and get an instant server-calculated premium breakdown.',
              icon: Sparkles,
            },
            {
              step: '02',
              title: 'Underwrite & Issue',
              desc: 'Underwriters review eligibility and risk tier. Once approved, an immutable versioned policy is issued.',
              icon: FileCheck2,
            },
            {
              step: '03',
              title: 'Claim & Settle Safely',
              desc: 'Submit claims with private evidence uploads. Claims officers assess and finance officers execute idempotent payouts.',
              icon: ShieldCheck,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="bg-white rounded-2xl border border-slate-200/80 p-7 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-bold tracking-widest text-[#2563EB] uppercase">
                    Step {item.step}
                  </span>
                  <Icon className="w-5 h-5 text-[#059669]" />
                </div>
                <h3 className="text-lg font-bold text-[#102A43]">{item.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQs */}
      <section className="bg-white border-t border-slate-200/80 py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-[#102A43] mb-8 text-center">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {FAQS.map((f, idx) => (
              <div key={f.q} className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between font-semibold text-[#102A43] hover:bg-slate-50"
                >
                  <span>{f.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                  />
                </button>
                {openFaq === idx && (
                  <div className="px-5 pb-4 text-sm text-slate-600">{f.a}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="contact" className="bg-[#102A43] text-blue-100 py-12 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-2.5 text-white font-bold text-lg">
              <ShieldLogo className="w-7 h-7" />
              InsureCore
            </div>
            <p className="mt-3 text-sm text-blue-200/80">
              Digital Insurance Policy, Underwriting & Claims Management Platform. Synthetic data &
              sandbox integrations only.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-white mb-3">Platform</h4>
            <ul className="space-y-2 text-sm text-blue-200/80">
              <li><Link href="/quote" className="hover:text-white">Get a Quote</Link></li>
              <li><Link href="/login" className="hover:text-white">Role Portals Login</Link></li>
              <li><Link href="/register" className="hover:text-white">Create Policyholder Account</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-white mb-3">Sandbox Contact</h4>
            <p className="text-sm text-blue-200/80">support@insurecore.demo</p>
            <p className="text-xs text-blue-300/60 mt-2">
              Educational assessment platform. No real financial or medical records processed.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
