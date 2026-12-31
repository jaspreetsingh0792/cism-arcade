/**
 * "Start here" links for the AAIA and AAISM hubs (issue #222).
 * Topic pages that already show in Search Console, each with a plain one-line description.
 * The build keeps only slugs that exist as indexable topic pages, so a renamed topic drops out quietly.
 */
export const AI_HUB_START = {
  aaia: {
    covers: 'AI audit',
    description: 'free AAIA (Advanced in AI Audit) practice questions on AI governance and risk, AI operations, and AI auditing tools and techniques, each with an explanation, the trap in the wrong answers and a memory hook. Free timed mocks, no sign-up.',
    start: [
      ['third-party-and-vendor-ai-risk', 'checking an AI vendor before the contract and after it'],
      ['ai-risk-treatment', 'how an auditor checks the treatment chosen for an AI risk'],
      ['generative-ai-and-llm-risks', 'prompt injection, data leakage and inaccurate output, and the controls for them'],
      ['use-of-generative-ai-by-auditors', 'using AI tools on an audit while the auditor stays responsible'],
      ['bias-and-fairness-testing-techniques-and-metrics', 'how to test an AI system for biased outcomes'],
      ['audit-sampling', 'choosing and sizing samples when you audit AI systems']
    ]
  },
  aaism: {
    covers: 'AI security management',
    description: 'free AAISM (Advanced in AI Security Management) practice questions on AI governance and programme management, AI risk management, and AI technologies and controls, each with an explanation, the trap in the wrong answers and a memory hook. Free timed mocks, no sign-up.',
    start: [
      ['ai-risk-appetite', 'how much AI risk the organisation will accept, and the limits that follow'],
      ['ethical-ai-principles', 'transparency, explainability and fairness in AI decisions'],
      ['training', 'role-based AI training and how to tell whether it worked'],
      ['generative-ai-and-llm-specific-risks', 'the risks that are particular to generative AI and LLMs'],
      ['ai-ml-lifecycle-security', 'security work at each stage of an AI system, from the use case onwards'],
      ['secure-data-pipelines', 'protecting the data that feeds an AI model, and checking it may be used']
    ]
  }
};
