// Fill these in to turn on accounts. Both values are public in the browser;
// Row Level Security is what keeps each person's rows private.
// Leave them empty to run in guest mode (this browser only).
//
// supabaseUrl:     Project URL, e.g. https://xxxxxxxx.supabase.co
// supabaseAnonKey: Project Settings → API → anon public key
//                  Never put the service_role key here.

//
// umamiSrc:        script URL of your Umami server, e.g. https://stats.securitycertprep.com/script.js
// umamiWebsiteId:  the website id Umami shows for securitycertprep.com
// umamiDomains:    only count visits on these hosts, e.g. securitycertprep.com (keeps local testing out)
//
// passExams:       exams whose monthly pass is on sale. Empty = payments off, waitlist only.
//                  Turn on only after every step in docs/PAYMENT-READINESS.md.
// passPrices:      the monthly price as shown, tax included: { pro: { EUR: '€…', USD: '…', INR: '…' }, entry: {…} }.
//                  An exam without a price in a currency can't be bought in it.
// passBilling:     true once subscriptions exist. Keep it true after sales stop, so people can still cancel.
// paddleToken:     Paddle client-side token (public by design); empty when using Stripe
// paddleSandbox:   true only while testing with a sandbox token
// studyAreas:      true once migration 022 is applied and the study-areas Edge Function (private repo) is deployed

export const CONFIG = {
  supabaseUrl: 'https://azwjvvshyammvxoumamq.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF6d2p2dnNoeWFtbXZ4b3VtYW1xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1ODk0NDEsImV4cCI6MjExMjE2NTQ0MX0.cbmorXcAgmE0QSIz7x-sbKV5j6l6zgM66zbFd1UNphw',
  umamiSrc: 'https://cloud.umami.is/script.js',
  umamiWebsiteId: '6ac5912b-a916-4871-b7c6-631ad2aeedac',
  umamiDomains: 'securitycertprep.com',
  passExams: [],
  passPrices: { pro: { EUR: '€4.99' }, entry: { EUR: '€4.99' } },
  passBilling: false,
  paddleToken: '',
  paddleSandbox: false,
  studyAreas: false
};
