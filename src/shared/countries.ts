// What each country calls things on an invoice. title: what the document is
// called when you're registered for tax (some countries require "Tax
// Invoice"). zero: the tax line when a registered business charges none,
// e.g. on an export.

import type { Business, CountryCode, Paper } from './types.ts';

export interface CountryInfo {
  name: string;
  idLabel: string;
  tax: string;
  /** the "registered for tax" switch, where the country has one */
  reg: string | null;
  title: string;
  zero?: string;
  usDates?: boolean;
}

export const COUNTRIES: Record<CountryCode, CountryInfo> = {
  AU: { name: 'Australia', idLabel: 'ABN', tax: 'GST', reg: 'Registered for GST', title: 'Tax Invoice', zero: 'GST-free' },
  CA: { name: 'Canada', idLabel: 'Business Number', tax: 'GST/HST', reg: 'Registered for GST/HST', title: 'Invoice', zero: 'GST/HST 0% (zero-rated)' },
  IN: { name: 'India', idLabel: 'GSTIN', tax: 'GST', reg: 'Registered for GST', title: 'Tax Invoice', zero: 'GST 0%' },
  NZ: { name: 'New Zealand', idLabel: 'GST number', tax: 'GST', reg: 'Registered for GST', title: 'Tax Invoice', zero: 'GST 0% (zero-rated)' },
  GB: { name: 'United Kingdom', idLabel: 'VAT number', tax: 'VAT', reg: 'Registered for VAT', title: 'Invoice', zero: 'VAT 0%' },
  US: { name: 'United States', idLabel: 'EIN', tax: 'Sales tax', reg: null, title: 'Invoice', usDates: true },
  '': { name: 'Somewhere else', idLabel: 'Tax ID', tax: 'Tax', reg: null, title: 'Invoice' },
};
export const COUNTRY_CODES = Object.keys(COUNTRIES).filter((c) => c) as Exclude<CountryCode, ''>[];
export const countryOf = (code: string | null | undefined): CountryInfo => COUNTRIES[(code || '') as CountryCode] || COUNTRIES[''];

// India's GST state codes (from Tiny Tally's shared/india.ts)
export const IN_STATES: Record<string, string> = { '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep',
  '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman and Nicobar Islands', '36': 'Telangana',
  '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory' };

// a sheet of paper in points: 1px on the page is 1pt on paper
export const PAPER: Record<Paper, { w: number; h: number; css: string }> = {
  a4: { w: 595, h: 842, css: 'A4' },
  letter: { w: 612, h: 792, css: 'letter' },
};
/** what you chose, or the usual for your country: Letter in the US and Canada */
export const paperOf = (b: Pick<Business, 'paper' | 'country'>): Paper => b.paper || (b.country === 'US' || b.country === 'CA' ? 'letter' : 'a4');
