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

export const CONFIG = {
  supabaseUrl: 'https://azwjvvshyammvxoumamq.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF6d2p2dnNoeWFtbXZ4b3VtYW1xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1ODk0NDEsImV4cCI6MjExMjE2NTQ0MX0.cbmorXcAgmE0QSIz7x-sbKV5j6l6zgM66zbFd1UNphw',
  umamiSrc: 'https://cloud.umami.is/script.js',
  umamiWebsiteId: '6ac5912b-a916-4871-b7c6-631ad2aeedac',
  umamiDomains: 'securitycertprep.com'
};
