/**
 * Lessons come with the exam pass. This list is public: titles, reading time and the bank topics each lesson covers.
 * The text is private (cism-arcade-banks, data/lessons) and served by get_lesson to pass holders only.
 * Each deploy rebuilds this file from the private lessons (scripts/build-lesson-index.mjs), so new lessons need no
 * change here. The copy in Git holds CISM only, for tests and local work.
 */
export const LESSON_INDEX = {
  cism: {
    'strategy': { title: 'Security strategy', domain: 1, minutes: 6, also: ['defining-information-security-strategy', 'alignment-of-information-security-strategy-with-organizational-goals-and-objectives', 'governance-and-strategy'] },
    'governance': { title: 'Security governance', domain: 1, minutes: 5, also: ['information-security-governance-frameworks-and-standards'] },
    'roles': { title: 'Security roles and responsibilities', domain: 1, minutes: 7, also: ['roles-and-responsibilities-of-the-board', 'organizational-structure'] },
    'information-security-policy-hierarchy': { title: 'Policies, standards and procedures', domain: 1, minutes: 6, also: ['policy'] },
    'culture': { title: 'Security culture', domain: 1, minutes: 6, also: ['organizational-culture', 'digital-trust-and-culture'] },
    'metrics': { title: 'Metrics and indicators', domain: 1, minutes: 6, also: ['metrics-and-kris', 'security-metrics', 'security-program-metrics'] },
    'business-case-development-and-justification-for-security-investments': { title: 'The business case', domain: 1, minutes: 6, also: [] },
    'legal': { title: 'Laws, contracts and notification', domain: 1, minutes: 7, also: ['legal-and-regulatory'] },
    'information-asset-identification': { title: 'Assets and classification', domain: 2, minutes: 6, also: ['information-asset-classification'] },
    'threat-and-threat-actor-identification': { title: 'Threats and threat intelligence', domain: 2, minutes: 6, also: ['threat-intelligence', 'threat-modelling', 'threat-assessment'] },
    'vulnerability-identification-and-assessment': { title: 'Vulnerabilities and patching', domain: 2, minutes: 6, also: ['vulnerability-management', 'vulnerability-and-patch-management-operations-and-configuration-management'] },
    'risk-assessment-methodologies': { title: 'Risk assessment', domain: 2, minutes: 6, also: ['risk-analysis-and-evaluation-to-determine-impact-and-likelihood', 'risk-management'] },
    'risk-treatment-options': { title: 'Risk treatment', domain: 2, minutes: 7, also: ['calculating-risk-values', 'control-selection'] },
    'risk-appetite': { title: 'Risk appetite, register and monitoring', domain: 2, minutes: 6, also: ['risk-register-development', 'risk-monitoring'] },
    'third-party-and-vendor-risk-assessment-and-due-diligence': { title: 'Third-party risk', domain: 2, minutes: 7, also: ['third-party', 'third-party-and-nth-party-risk'] },
    'information-security-program-development': { title: 'Building the security programme', domain: 3, minutes: 6, also: [] },
    'security-control-design': { title: 'Control design and testing', domain: 3, minutes: 6, also: ['controls-and-assurance'] },
    'security-architecture-and-defense-in-depth': { title: 'Security architecture', domain: 3, minutes: 6, also: ['zero-trust', 'ea', 'security-architecture'] },
    'identity-and-access-management': { title: 'Identity and access management', domain: 3, minutes: 7, also: ['iam-and-api-security'] },
    'network': { title: 'Networks, encryption and industrial systems', domain: 3, minutes: 6, also: ['ot-security'] },
    'cloud-security-and-shared-responsibility': { title: 'Cloud security and shared responsibility', domain: 3, minutes: 6, also: ['cloud-architecture'] },
    'security-in-the-system-and-software-development-life-cycle': { title: 'Secure development', domain: 3, minutes: 6, also: ['policy-as-code-and-devsecops'] },
    'security-awareness-and-training-program-design-and-measurement': { title: 'Awareness and training', domain: 3, minutes: 6, also: ['awareness-and-training'] },
    'emerging-technology-security': { title: 'AI and new technology', domain: 3, minutes: 6, also: ['ai-governance', 'ai-supply-chain', 'ai-security', 'quantum-computing'] },
    'incident-management-program-objectives': { title: 'Incident programme and team roles', domain: 4, minutes: 6, also: ['incident-response-team-roles', 'incident-communication'] },
    'business-impact-analysis': { title: 'Business impact analysis', domain: 4, minutes: 7, also: [] },
    'business-continuity-plan-development-and-alternate-recovery-site-strategies': { title: 'Continuity and disaster recovery', domain: 4, minutes: 7, also: ['disaster-recovery-planning', 'bc-dr'] },
    'testing-incident-response': { title: 'Testing and exercises', domain: 4, minutes: 6, also: [] },
    'incident-detection': { title: 'Detecting and classifying incidents', domain: 4, minutes: 7, also: ['incident-classification', 'apt', 'ai-enabled-threats'] },
    'containment': { title: 'Containment', domain: 4, minutes: 8, also: ['containment-and-response'] },
    'digital-forensics': { title: 'Digital forensics', domain: 4, minutes: 7, also: ['forensics', 'insider-threat'] },
    'post-incident-review': { title: 'Post-incident review', domain: 4, minutes: 7, also: ['post-incident-and-hunting'] }
  }
};
