/**
 * Question-led titles, descriptions and one-sentence definitions for topic pages that already rank
 * on page one with no clicks (Search Console, issue #80). Keyed by exam/slug.
 * Titles stay under about 60 characters and descriptions under 160, so neither is cut off in results.
 */
export const TOPIC_SNIPPETS = {
  'cc/backup-types-and-restoration-strategies': {
    title: 'Full vs Incremental vs Differential Backups | CC Practice',
    description: 'Which backups do you need to restore a file? Compare three backup types, follow a worked recovery example and try free CC practice questions.',
    definition: 'Start with the last full backup. A differential restore adds the latest differential copy. An incremental restore needs each later incremental copy in order.'
  },
  'cc/risk-treatment-options': {
    title: 'Four Risk Treatment Options With Examples | CC Practice',
    description: 'Compare risk avoidance, mitigation, transfer and acceptance in one supplier scenario. Test the distinction with free CC questions and explanations.',
    definition: 'Risk treatment is the decision about what to do with an identified risk. In a scenario question, look for the action the owner actually took.'
  },
  'aaia/ai-risk-treatment': {
    title: 'AI Risk Treatment for Auditors | AAIA Practice Questions',
    description: 'Which evidence shows an AI control works? Compare four treatment options, assess residual risk in a bank example and try free AAIA questions.',
    definition: 'AI risk treatment is choosing how to respond to an assessed AI risk: reduce it, transfer it, avoid it or accept it within the organization’s risk appetite.'
  },
  'aaia/generative-ai-and-llm-risks': {
    title: 'What Are the Risks of Generative AI and LLMs? AAIA Practice',
    description: 'What can go wrong with generative AI and LLMs? Free AAIA practice questions on hallucination, prompt injection and data leakage, with explanations.',
    definition: 'Generative AI and LLM risks are the harms specific to models that produce text, code or images, such as made-up answers, prompt injection, leaked sensitive data and outputs used without review.'
  },
  'cc/authentication-methods-and-factors': {
    title: 'Authentication Factors and MFA Examples | CC Practice',
    description: 'Does a PIN plus a password count as MFA? Compare knowledge, possession and biometric factors, then try CC questions with explanations.',
    definition: 'Authentication proves a claimed identity with something you know, something you have or something you are. Using two or more different types of factor is multifactor authentication.'
  },
  'cc/cia-triad': {
    title: 'CIA Triad Explained With Examples | CC Practice Questions',
    description: 'Which goal fails when results are leaked, altered or unavailable? Compare confidentiality, integrity and availability in a CC exam example.',
    definition: 'The CIA triad is the three goals of information security: confidentiality (only authorized people can read data), integrity (data stays accurate and unaltered) and availability (systems and data work when needed).'
  }
};
