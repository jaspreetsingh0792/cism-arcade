// Topic pages added to the sitemap in batches, below the SITEMAP_MIN_QUESTIONS threshold.
// Each batch is chosen from Search Console data, then watched for a few weeks (Indexing → Pages,
// "Crawled, currently not indexed") before the next one is added. See docs/SEO-GROWTH.md.

export const SITEMAP_BATCHES = [
  {
    batch: 1,
    added: '2026-12-16',
    // Search Console, Performance → Pages, last 3 months (to 2026-12-16), web search. Impressions on an old
    // redirecting slug count for the page it redirects to.
    rule: 'Indexable topic pages outside the sitemap with 3 or more impressions, or 2 impressions at an average position of 10 or better. Only distinct topics (excluded-pages groups A and B): no page that overlaps a deeper sibling or shows all of a 2–3 question topic.',
    urls: [
      '/ccoa/mitre-attack-framework-structure-and-usage.html',
      '/ccsp/data-classification.html',
      '/cisa/post-implementation-review-and-project-closure.html',
      '/cgeit/it-asset-management-lifecycle.html',
      '/cc/privacy-regulations-such-as-gdpr.html',
      '/csslp/code-review-and-peer-review-practices.html',
      '/cisa/isaca-it-audit-and-assurance-standards.html',
      '/csslp/data-classification-and-handling-requirements.html',
      '/cc/incident-response-lifecycle-phases.html',
      '/csslp/privacy-by-design-and-data-protection-principles.html',
      '/secplus/data-types.html',
      '/csslp/build-integrity-and-frameworks-such-as-slsa.html',
      '/cdpse/data-protection-impact-assessments.html',
      '/issap/security-architecture-frameworks-and-reference-models.html',
      '/cissp/privacy-protection.html',
      '/cgrc/testing-techniques.html',
      '/ccsp/privacy-regulations-and-frameworks.html',
      '/cissp/data-remanence-and-secure-data-destruction.html',
      '/cdpse/privacy-audits.html',
      '/sscp/privacy-principles-and-data-protection-requirements.html',
      '/secplus/agreement-types.html',
      '/cism/roles.html',
      '/aaia/use-of-generative-ai-by-auditors.html',
      '/securityx/governance-frameworks.html',
      '/ccsp/data-loss-prevention.html',
      '/cdpse/breach-and-privacy-incident-response.html',
      '/cdpse/records-of-processing-activities.html',
      '/cgeit/application-portfolio-and-technology-portfolio-management.html',
      '/pentest/api-attacks-and-cloud-attacks.html',
      '/cdpse/privacy-roles-and-responsibilities.html',
      '/cgrc/security-and-privacy-governance-frameworks-and-committees.html',
      '/crisc/risk-management-metrics.html',
      '/sscp/legal.html',
      '/ccsp/encryption-at-rest.html',
      '/cism/risk-treatment-options.html',
      '/cdpse/lawful-bases-for-processing-and-consent-requirements.html',
      '/cdpse/privacy-awareness-and-training-programs.html',
      '/sscp/business-continuity-planning-and-plan-testing-methods.html',
      '/cisa/software-development-methodologies.html',
      '/cissp/asset-ownership.html',
      '/cgeit/enterprise-risk-management-integration-with-it-risk.html',
      '/ccsp/cloud-data-lifecycle-phases-and-associated-security-controls.html',
      '/ccsp/cloud-service-models.html',
      '/csslp/memory-safety-flaws.html',
      '/cysa/breach-notification-and-regulatory-reporting-requirements.html'
    ]
  },
  {
    batch: 2,
    added: '2026-12-17',
    rule: 'Top 25 distinct group A/B topics outside the live sitemap by final Search Console web impressions, 2026-09-18 through 2026-12-16 Pacific (available data only). Break ties by better average position, then URL. Direct URL matches only.',
    urls: [
      '/cc/backup-types-and-restoration-strategies.html',
      '/pentest/buffer-overflows.html',
      '/cc/business-continuity-planning-and-testing.html',
      '/pentest/lateral-movement-techniques.html',
      '/cissp/privileged-access-management.html',
      '/cissp/risk-management.html',
      '/cgrc/privacy-data-inventory-and-personally-identifiable-information.html',
      '/pentest/compliance-frameworks-and-regulatory-requirements.html',
      '/pentest/authorization-letters-and-permission-to-test-documentation.html',
      '/crisc/endpoint.html',
      '/ccsp/capacity.html',
      '/cissp/voice.html',
      '/secplus/infrastructure-security.html',
      '/sscp/containment.html',
      '/csslp/confidentiality.html',
      '/cisa/backup.html',
      '/cdpse/privacy-governance-frameworks-and-models.html',
      '/aaia/bias-and-fairness-testing-techniques-and-metrics.html',
      '/csslp/data-flow-diagrams-and-trust-boundaries.html',
      '/csslp/abuse-cases-and-misuse-cases.html',
      '/aaia/audit-sampling.html',
      '/sscp/cloud-security-shared-responsibility-and-service-models.html',
      '/crisc/cryptography.html',
      '/cgrc/legal.html',
      '/secplus/technical.html'
    ]
  }
];

export const SITEMAP_BATCH_URLS = SITEMAP_BATCHES.flatMap((b) => b.urls);
