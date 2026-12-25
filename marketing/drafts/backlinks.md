# Backlink outreach drafts

Drafts only. The owner sends each one personally, after reading the target's contribution rules. Log each send in [../channels.md](../channels.md).

Why: Google has indexed 304 of the site's pages and shows it at an average position of 34 (Search Console, December 2026). A handful of relevant links from study-resource lists is the fastest way to earn more crawling and trust.

## 1. GitHub resource lists

Open a pull request (or an issue, if the list says so) that adds one line in the list's own format. Check before sending:

- The list is still maintained (a commit in the last 6 months).
- The list accepts free tools. Never pitch a list that only covers paid material.
- The added line follows the list's own format and alphabetical order.

| List | Fit | Line to add |
| --- | --- | --- |
| [connectans/awesome-CISSP-CCSP](https://github.com/connectans/awesome-CISSP-CCSP) | CISSP and CCSP | `- [SecurityCertPrep](https://securitycertprep.com/cissp/) - Free original CISSP and CCSP practice questions by domain, with the trap behind each wrong answer. No sign-up.` |
| [jefferywmoore/CISSP-Study-Resources](https://github.com/jefferywmoore/CISSP-Study-Resources) | CISSP, personal list | Issue rather than PR: "Free CISSP question bank you may want to try". Accept a no. |
| [lucthienphong1120/security-certification-roadmap](https://github.com/lucthienphong1120/security-certification-roadmap) | Many certifications | Only if it has a resources section. |
| [getvmio/free-security-resources](https://github.com/getvmio/free-security-resources) | Free resources | `- [SecurityCertPrep](https://securitycertprep.com/) - Free practice questions for 21 ISACA, ISC2 and CompTIA certifications, with explanations and timed mocks.` |

Pull request text:

> Adds SecurityCertPrep, a free practice question site for CISSP, CCSP and 19 other security certifications. The questions are original (no dumps), every answer explains why the tempting wrong option is wrong, and there's no sign-up. Disclosure: I run it. Happy to change the wording or close this if it doesn't fit the list.

## 2. Show HN

Post only once, on a weekday morning US time, and stay around to answer comments.

Title: `Show HN: Free security-certification practice questions that explain the trap`

Text:

> I built SecurityCertPrep (https://securitycertprep.com) while studying for CISM. Most free practice sites either copy exam dumps or tell you only the right letter. This one has original questions for 21 ISACA, ISC2 and CompTIA exams. Each answer explains why the tempting wrong option is wrong, which is what these "BEST/FIRST" exams test.
>
> It's a static site on GitHub Pages; the question bank loads per question through a rate-limited Supabase function, so the bank isn't scraped in one go. Progress stays in localStorage, with optional sign-in to sync. There's a daily 10-question quiz per exam, timed mocks and a readiness estimate by domain.
>
> I'd love feedback on question quality. Every question has a "Report this question" link.

## 3. ISACA and ISC2 chapter study groups

Chapters run exam study groups and often share free resources with members. Find the chapter's education or certification contact on its own site. Send from hello@securitycertprep.com, signed as SecurityCertPrep. Write to one chapter at a time, never in bulk.

Subject: `Free practice questions for your CISM/CISA/CISSP study group`

> Hello,
>
> SecurityCertPrep (https://securitycertprep.com) is a free practice site with original questions for CISM, CISA, CRISC, CISSP and 17 other security exams. Every answer explains the reasoning and the trap in the wrong options. Learners can use it with no sign-up, and there's a 10-question daily quiz for each exam.
>
> If it would help your study group, feel free to share it with members. We'd also welcome reports of any question that seems wrong; each question has a report link.
>
> It's unofficial and not affiliated with ISACA or ISC2.
>
> SecurityCertPrep

## 4. Study blogs and small training sites (the embeddable question)

For sites that already write about one of the 21 exams and have no practice questions of their own. Name the actual page you read. One site at a time, one follow-up at most. The code is at https://securitycertprep.com/trainers/#embed.

Subject: `A free daily [CISSP] question for your [page name] page`

> Hi [name],
>
> I read your [CISSP study plan] page and thought a practice question might suit it. I run SecurityCertPrep, and we have a free box you can paste into a page. It shows one new [CISSP] question a day, with the answer and why the tempting wrong option is wrong. Your readers don't need to sign up.
>
> The code and a preview are here: https://securitycertprep.com/trainers/#embed
>
> It's unofficial and the questions are our own writing. If it's not a fit, no problem at all.
>
> SecurityCertPrep
