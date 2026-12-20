import type { WorkType } from './schema';

export interface SampleRequest {
  id: string;
  title: string;
  workType: WorkType;
  text: string;
  description: string;
}

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: 'sample-modern-website',
    title: 'Short vague website ask',
    workType: 'website_app',
    text: 'Build a modern website quickly',
    description: 'Minimal English one-liner packed with vague terms and missing scope.',
  },
  {
    id: 'sample-hinglish-bakery',
    title: 'Messy Hinglish WhatsApp request',
    workType: 'website_app',
    text: [
      'Bhai ek simple sa website chahiye hamari Jaipur bakery ke liye, achha aur modern look ho.',
      'Menu dikhana hai aur WhatsApp order button lagana hai, baaki etc dekh lenge.',
      'Jaldi bana dena, budget sasta hi rakhna zyada nahi.',
      'Call karo +91 98765 43210 pe ya details bhejo ramesh.sharma@jaipurbakes.in pe.',
    ].join('\n'),
    description:
      'Realistic Hinglish small-business request containing dummy phone & email for PII masking.',
  },
  {
    id: 'sample-design-branding',
    title: 'Vague logo & social design ask',
    workType: 'design',
    text: 'Need a clean, minimal, premium logo and a few nice Instagram post templates similar to Blinkit. Keep it professional and affordable, needed ASAP.',
    description: 'Design request with ambiguous deliverables, references, and urgency.',
  },
];
