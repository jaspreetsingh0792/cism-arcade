/**
 * Question-led titles, descriptions and one-sentence definitions for topic pages that already rank
 * on page one with no clicks (Search Console, issue #80). Keyed by exam/slug.
 * Titles stay under about 60 characters and descriptions under 160, so neither is cut off in results.
 */
export const TOPIC_SNIPPETS = {
  'aaia/ai-risk-treatment': {
    title: 'How Do You Treat an AI Risk? AAIA Practice Questions',
    description: 'How do you treat an AI risk? Mitigate, transfer, avoid or accept it. Free AAIA practice questions with the trap behind each wrong answer.',
    definition: 'AI risk treatment is choosing how to respond to an assessed AI risk: reduce it, transfer it, avoid it or accept it within the organization’s risk appetite.'
  },
  'aaia/generative-ai-and-llm-risks': {
    title: 'What Are the Risks of Generative AI and LLMs? AAIA Practice',
    description: 'What can go wrong with generative AI and LLMs? Free AAIA practice questions on hallucination, prompt injection and data leakage, with explanations.',
    definition: 'Generative AI and LLM risks are the harms specific to models that produce text, code or images, such as made-up answers, prompt injection, leaked sensitive data and outputs used without review.'
  },
  'cc/authentication-methods-and-factors': {
    title: 'What Are the Authentication Factors? CC Practice Questions',
    description: 'Know, have or are? Free CC practice questions on authentication methods and factors, with the trap behind each wrong answer.',
    definition: 'Authentication proves a claimed identity with something you know, something you have or something you are. Using two or more different types of factor is multifactor authentication.'
  },
  'cc/business-continuity-planning-and-testing': {
    title: 'Business Continuity Test Types: CC Practice Questions',
    description: 'Tabletop, walkthrough, simulation, parallel or full interruption? Free CC practice questions on continuity test types, with the trap in each wrong answer.',
    definition: 'Business continuity testing checks that a recovery plan works before a real outage. Tests range from discussion-only exercises to a full interruption that moves live work to the recovery site.'
  },
  'cc/cia-triad': {
    title: 'What Is the CIA Triad? CC Practice Questions (Free)',
    description: 'What is the CIA triad? Confidentiality, integrity and availability. Free CC practice questions with explanations and the trap in each wrong answer.',
    definition: 'The CIA triad is the three goals of information security: confidentiality (only authorized people can read data), integrity (data stays accurate and unaltered) and availability (systems and data work when needed).'
  }
};
