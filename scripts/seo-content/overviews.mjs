/**
 * Short original overviews shown above the questions on topic pages that rank with no content to match
 * (Search Console, issue #84). Keyed by exam/slug. `description` replaces the default meta description.
 */
export const TOPIC_OVERVIEWS = {
  'cc/privacy-regulations-such-as-gdpr': {
    description: 'What is GDPR? A short plain-English overview of its principles and data-subject rights, how HIPAA and PCI DSS differ, and free CC practice questions.',
    title: 'GDPR, HIPAA and PCI DSS in brief',
    intro: 'The General Data Protection Regulation (GDPR) is the European Union law on personal data. It applies to organizations established in the EU, and to organizations elsewhere that offer goods or services to people in the EU or monitor their behavior there.',
    principlesTitle: 'Core principles',
    principles: [
      'Lawfulness, fairness and transparency',
      'Purpose limitation: use data only for the stated purpose',
      'Data minimisation: collect only what is needed',
      'Accuracy',
      'Storage limitation: keep data no longer than needed',
      'Integrity and confidentiality: protect it with suitable security',
      'Accountability: be able to show compliance'
    ],
    rightsTitle: 'Data-subject rights',
    rights: [
      'Access their data',
      'Correct wrong data',
      'Have data erased',
      'Restrict or object to processing',
      'Receive their data in a portable form'
    ],
    othersTitle: 'How HIPAA and PCI DSS differ',
    others: [
      'HIPAA is a US law. It covers health information held by healthcare providers, health plans and their business associates.',
      'PCI DSS is an industry standard, not a law. It is maintained by the PCI Security Standards Council, which the major card brands founded, and enforced through contracts. It covers anyone who stores, processes or transmits payment card data.'
    ],
    closing: 'GDPR protects the person whose data it is, whatever the sector. HIPAA is limited to health data and PCI DSS to card data.'
  }
};
