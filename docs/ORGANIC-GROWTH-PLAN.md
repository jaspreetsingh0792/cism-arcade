# Organic growth plan: next four weeks (CISM first)

For the owner. Nothing here is posted or sent automatically: you publish and send everything yourself. No bulk outreach, no testimonials we don't have, no extra accounts, no paid links. Backlink drafts already exist in [../marketing/drafts/backlinks.md](../marketing/drafts/backlinks.md); this plan does not repeat them.

Baseline (16 December 2026): 385 weekly visitors. Direct 73%, social 21%, search 4%. Google: 657 impressions and 2 clicks in a week, with daily impressions rising from 0 to 296. These are targets to watch, not promises.

## Week 1: deploy and verify
- Review the local branch `seo-cism-growth`, especially the hand-written explanations in `scripts/seo-content/cism.mjs`. Deploy when you are happy with it.
- In Search Console, use URL Inspection on `/cism/`, the four `/cism/domain-N/` pages and the four guides. Request indexing for those nine only.
- Post #1 below on LinkedIn, linking the FIRST/BEST/MOST guide with the LinkedIn UTM from [SEO-GROWTH.md](SEO-GROWTH.md).
- Turn on the daily CISM email for anyone who asks in Reddit replies (they subscribe themselves).

## Week 2: be useful where candidates already ask
- r/CISM and r/ISACA: answer 3–5 real questions a week with the reasoning, in the thread itself. Link a guide only when it answers the question better than a reply can. Say you run the site.
- ISACA Engage community (CISM topic): share post #2 as a discussion, not a link drop. Follow that community's rules on self-promotion.
- Send outreach message A to one or two study-resource maintainers who list free CISM material.

## Week 3: give returning learners a reason to come back
- Promote the daily quiz (`/daily/cism/`) in your own replies and posts: one question a day is the lowest-effort habit.
- Post #3 (the 30-day plan) as a LinkedIn carousel or text post.
- Run `node scripts/gsc-report.mjs` on fresh exports. Improve the titles and openings of any CISM page sitting at positions 4–20.

## Week 4: earn links from people who teach
- Send outreach message B to a security newsletter or study-group organiser. Offer a free resource; don't ask for a backlink.
- Post #4 and #5.
- Compare weeks 1 and 4 in Search Console and Umami, using the funnel in SEO-GROWTH.md. Decide whether CISA gets the CISM treatment next.

## Five educational post ideas (each must stand alone without the link)
1. **"Three of these four answers are correct. Only one is CISM-correct."** Show one sample question and explain FIRST vs BEST. Link: FIRST/BEST/MOST guide.
2. **"Who decides to take a revenue system offline during an incident?"** Walk through the business-owner principle using the containment sample. Link: think-like-a-manager guide.
3. **"A 30-day CISM plan that admits it's only a starting point."** List the weekly structure and say clearly that people new to management need longer. Link: study plan.
4. **"What actually changed in the CISM exam on 3 November 2026."** Give ISACA's stated changes and the new weights, keeping facts apart from advice. Link: outline guide.
5. **"Why 'mitigate' is the wrong reflex on risk questions."** Give the avoid / transfer / accept examples from Domain 2. Link: Domain 2 page.

## Outreach message A: study-resource maintainer
> Hi [name], I found your [list/page] of CISM study resources while preparing material myself. I run SecurityCertPrep, a free CISM practice site: 1,000+ original questions, each explaining why the tempting wrong answer is wrong, with no sign-up. If it fits your list, the overview is at securitycertprep.com/cism/. If it doesn't fit, no reply is needed, and thanks for keeping the list up to date.

## Outreach message B: newsletter or study-group organiser
> Hi [name], your [newsletter/group] helps a lot of people preparing for ISACA exams. I wrote a short, free guide on reading CISM "FIRST / BEST / MOST" questions, with worked examples: securitycertprep.com/cism/guides/first-best-most-questions.html. Feel free to share or quote it if it's useful to your readers. Disclosure: I run SecurityCertPrep, an independent practice site not affiliated with ISACA.

Send each one personally, adapted to the person, and log it in [../marketing/channels.md](../marketing/channels.md).
