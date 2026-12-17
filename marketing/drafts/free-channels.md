# Free channels: copy-paste drafts (18 December 2026)

Drafts only. The owner creates the accounts, reads each site's rules and posts. Agents never post. After posting, add a line to the log in [../channels.md](../channels.md) so the weekly funnel can be read against it.

Order: do 1 and 2 first (no audience needed, lasting value), then one community post a day at most.

Facts used below (checked 18 December 2026): 21 exams, 20,000+ original questions, no sign-up, a 10-question daily quiz per exam, a 25-question timed quick mock, and the CVSS v3.1 calculator at /tools/cvss-calculator.html.

---

## 1. Bing Webmaster Tools (5 minutes, no post)

Feeds Bing, DuckDuckGo, Yahoo and ChatGPT search. The site already sends IndexNow pings, but it isn't registered in Bing's dashboard.

1. Go to bing.com/webmasters and sign in with the Google account that owns Search Console.
2. Choose **Import from Google Search Console** and pick securitycertprep.com. This verifies the site with no file or tag.
3. Under Sitemaps, check https://securitycertprep.com/sitemap.xml was imported; if not, submit it.

---

## 2. GitHub list: fabionoth/awesome-cyber-security

About 2,000 stars, merged six pull requests on 17 December, and its **Certification** section already lists a free practice-question site in this exact format.

Edit `README.md` on GitHub (it forks for you), and add this line directly under the existing Courseiva line in the Certification section:

```
- [SecurityCertPrep](https://securitycertprep.com/) — Free, original practice questions for 21 security certifications including CISSP, CISM, CISA and Security+, with the trap behind every wrong answer. No sign-up.
```

Pull request title:

```
Add SecurityCertPrep to Certification
```

Pull request text:

```
Adds SecurityCertPrep, a free practice question site for 21 ISACA, ISC2 and CompTIA certifications. The questions are original (no dumps), every answer explains why the tempting wrong option is wrong, and there's no sign-up. Disclosure: I run it. Happy to change the wording or close this if it doesn't fit.
```

Skip: connectans/awesome-CISSP-CCSP (closed a similar practice-question PR without merging) and jefferywmoore/CISSP-Study-Resources (now promotes its own paid platform).

---

## 3. Show HN (the CVSS calculator)

Post on a weekday between 14:00 and 16:00 CET, and stay for two hours to answer comments. Never ask anyone to upvote.

Title (max 80 characters):

```
Show HN: A free CVSS v3.1 calculator that explains what each metric means
```

URL:

```
https://securitycertprep.com/tools/cvss-calculator.html
```

First comment, posted by you straight after:

```
I made this while writing practice questions on vulnerability scoring for security certification exams. Most CVSS calculators give you a number; I wanted one that also shows the Impact and Exploitability subscores, so you can see why AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N lands at 7.5 and not 9.8.

You can click the metrics or paste a vector in any order (CVSS:3.0 and 3.1 prefixes both work). The address bar keeps the vector, so a result can be shared as a link. The maths follows the FIRST v3.1 specification, including the Roundup function from Appendix A. I checked it against 19 published scores and against a separate Python implementation on all 2,592 possible vectors.

It’s a static page with no sign-up and no ads. CVSS 4.0 isn't supported yet; tell me if that's what you'd want next.
```

---

## 4. Reddit (account u/SecurityCertPrep)

Reddit couldn't be read automatically, so these rules are NOT checked. Before each post, read the sidebar and pinned post. If self-promotion is banned, don't post: answer questions in comments instead (the thread scout issue has drafts) and leave the link out unless someone asks.

One subreddit per day. Never post the same text twice. Reply to every comment within a day.

### r/cissp

Title:

```
Free CISSP practice questions that explain why the tempting answer is wrong (no sign-up)
```

Text:

```
I kept missing CISSP-style questions for the same reasons: picking the technical fix when the question wanted the manager's view, or choosing "a good answer" over the BEST one. So I built SecurityCertPrep, where every question explains the trap in the wrong option you were tempted by.

- Free, no sign-up, works on a phone
- Practice by domain, a 10-question daily quiz, and a 25-question timed quick mock
- All questions are original, not dumps

https://securitycertprep.com/cissp/

Disclosure: I run it. If a question looks wrong to you, each one has a report link, and I'd genuinely like to know.
```

### r/CompTIA or r/securityplus

Title:

```
Free daily 10-question Security+ quiz with explanations for every wrong answer
```

Text:

```
I made a free daily Security+ quiz: 10 original questions a day, and each answer explains why the other options are wrong, which helps most on the "two answers look right" questions. No sign-up.

https://securitycertprep.com/daily/secplus/

There's also a timed quick mock and practice by exam domain. Disclosure: I run the site, and it isn't affiliated with CompTIA. Feedback on question quality is very welcome.
```

### r/CISM

Title:

```
Free CISM practice: original questions that explain the "FIRST/BEST" trap
```

Text:

```
I'm preparing for CISM myself and built a free practice site around the part I found hardest: questions where every option is reasonable but only one is what the security manager should do FIRST.

Every answer explains the reasoning and the tempting wrong option. No sign-up, a 10-question daily quiz, and a 25-question timed mock.

https://securitycertprep.com/cism/

Disclosure: I run it; not affiliated with ISACA. If any question seems off, use the report link on it.
```

### r/netsecstudents (CVSS calculator)

Title:

```
Made a free CVSS v3.1 calculator that shows the subscores and explains each metric
```

Text:

```
For anyone learning vulnerability scoring for PenTest+, CySA+ or Security+: this calculator shows the Impact and Exploitability subscores, not just the final number, plus worked examples (why 9.8 vs 7.5 vs 6.1).

Click the metrics or paste a vector. The link keeps the vector, so you can share a result.

https://securitycertprep.com/tools/cvss-calculator.html

Disclosure: I made it. Free, no sign-up.
```

---

## 5. Directory listings (permanent free links)

### AlternativeTo (alternativeto.net, "Suggest new application")

- Name: `SecurityCertPrep`
- Website: `https://securitycertprep.com/`
- Platforms: Online (works in a phone browser)
- License: Free
- Category: Education
- Tags: `cissp`, `cism`, `security-plus`, `exam-preparation`, `practice-tests`
- Alternative to: add it as an alternative to the practice-test apps it is genuinely comparable with (Pocket Prep, Boson ExSim). Only choose apps you've seen.
- Description:

```
Free practice questions for 21 security certifications, including CISSP, CISM, CISA, CRISC, CCSP and CompTIA Security+, CySA+ and PenTest+. Every question is original and explains why the tempting wrong answer is wrong. Practice by domain, take a 10-question daily quiz or a timed mock, and see a readiness estimate per domain. No sign-up needed; progress stays in your browser.
```

### SaaSHub (saashub.com, "Submit a product")

- Name: `SecurityCertPrep`
- Tagline (short):

```
Free security certification practice questions that explain the trap
```

- Description: use the AlternativeTo description above.
- Pricing: Free
- Category: Education / Exam preparation

---

## 6. LinkedIn (your own profile)

```
CVSS trap that catches a lot of security exam candidates:

AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N scores 7.5, not 9.8.

Same network attack, no privileges, no user interaction. The only difference is impact: it reads data (Confidentiality High) but can't change it or take the system down. The impact subscore drops from 5.9 to 3.6, and the base score follows.

I built a free calculator that shows both subscores and explains each metric, for anyone studying PenTest+, CySA+ or Security+:
https://securitycertprep.com/tools/cvss-calculator.html

#CVSS #CyberSecurity #CompTIA #VulnerabilityManagement
```

---

## 7. Discord and Telegram study groups

Message the admin first; post only if they say yes.

```
Hi! I run SecurityCertPrep, a free practice site with original questions for CISSP, CISM, Security+ and 18 other security exams; every answer explains the trap. No sign-up, no ads. Would it be OK to share it in the resources channel? If not, no problem at all.
```
