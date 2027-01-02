// Hand-written CISM content for the static pages built by scripts/build-pages.mjs.
// Exam facts here were checked against the official ISACA pages in SOURCES on REVIEWED.
// Change REVIEWED only after a person re-checks those facts: the pages show it as the review date.
//
// Sample questions are referenced by id. Every id must already be one of the three public samples
// on a CISM topic page, so these pages never publish question text from the private bank that
// was not public before (tested in test/cism-landing.test.js).

export const REVIEWED = '2026-12-16';
export const REVIEWED_LABEL = '16 December 2026';

export const SOURCES = [
  { href: 'https://www.isaca.org/credentialing/cism/cism-exam-content-outline', label: 'CISM exam content outline (ISACA)' },
  { href: 'https://www.isaca.org/about-us/newsroom/press-releases/2026/isaca-updates-cism-exam-content-outline-factoring-in-todays-technologies-security-responsibilities', label: 'ISACA press release, 10 September 2026: CISM exam content outline update' },
  { href: 'https://www.isaca.org/credentialing/exam-candidate-guides', label: 'ISACA exam candidate guides (exam length, scoring)' },
  { href: 'https://support.isaca.org/s/article/Exams-How-is-my-Certification-exam-scored-brief-version', label: 'ISACA support: how certification exams are scored' },
  { href: 'https://www.isaca.org/credentialing/cism/get-cism-certified', label: 'Get CISM certified: experience and CPE requirements (ISACA)' }
];

// Facts stated by ISACA (see SOURCES). Weights and domain names come from js/domains.js and are tested against this list.
export const EXAM_FACTS = {
  questions: 150,
  minutes: 240,
  scale: '200 to 800',
  pass: 450,
  outlineDate: '3 November 2026',
  weights: [18, 20, 33, 29]
};

/** Ten samples for /cism/, spread across the domains roughly by weight. */
export const LANDING_SAMPLES = [
  {
    id: 'cism-sim-001',
    principle: 'Find the root cause in governance, not the symptom in delivery.',
    others: 'Missing cloud patterns (B) and a short-staffed team (D) would slow reviews, not let three initiatives skip them entirely. The framework choice (C) is a distraction: no framework helps if projects never pass through the review gate.'
  },
  {
    id: 'cism-sim-008',
    principle: 'Security enables the business need; it does not just say no.',
    others: 'Blocking (A) and DLP (B) push people to personal devices and other tools, so the risk moves rather than shrinks. Training (D) helps but leaves the time-saving need unmet, so the behaviour continues.'
  },
  {
    id: 'cism-sim-021',
    principle: 'Intelligence starts with requirements: what threats matter to this organisation.',
    others: 'Misconfigured rules (B) or fast-rotating attacker infrastructure (C) could add some noise or misses, but the scenario points to indicators that do not match this organisation’s threats. More analysts (D) would only process the noise faster.'
  },
  {
    id: 'cism-sim-027',
    principle: 'Risk ratings are only as good as the evidence behind them.',
    others: 'The scale (A), the look-back period (B) and the missing impact rating (D) are real method weaknesses, but none is as serious as rating likelihood low when the organisation cannot see endpoint attacks at all.'
  },
  {
    id: 'cism-sim-047',
    principle: 'In every cloud service model, the customer stays accountable for its data and who can access it.',
    others: 'In a PaaS database the provider patches the engine (A), hardens the host (B) and secures the hypervisor and hardware (D). Who can reach the data, and how sensitive it is, stays with the customer.'
  },
  {
    id: 'cism-sim-061',
    principle: 'Remove the exposure instead of monitoring it more closely.',
    others: 'Monthly reviews (A) find excess rights later, they do not remove them. Phishing-resistant MFA (C) and separate admin accounts (D) protect the logon, but 40 people still hold permanent global rights.'
  },
  {
    id: 'cism-sim-074',
    principle: 'Build security into a decision while you still have leverage.',
    others: 'A questionnaire at onboarding (B), the first annual review (C) or waiting for an incident (D) all come after the contract is signed, when the provider no longer has to accept new requirements.'
  },
  {
    id: 'cism-sim-078',
    principle: 'Know the full scope before acting, so one response ends the intrusion.',
    others: 'Preserving evidence (A) matters, but the question is about why to wait, and the unknown scope is the bigger risk. Downtime (B) is a business trade-off, not a security reason to delay. Regulators (C) are notified as the law requires; they do not normally approve eradication steps.'
  },
  {
    id: 'cism-sim-096',
    principle: 'A lesson is learned only when an owner closes the action.',
    others: 'A faster review (A), wider circulation (C) and training content (D) all share the findings. None of them makes sure anyone fixes anything, which is what failed three times.'
  },
  {
    id: 'cism-d4-g0095',
    principle: 'The business owner accepts business risk; security advises.',
    others: 'IT operations (A), the CISO alone (B) and the response lead (C) all hold useful facts, but none of them owns the revenue impact of taking the service offline.'
  }
];

/** Per-domain pages at /cism/domain-N/. Text is specific to each domain on purpose. */
export const DOMAIN_PAGES = {
  1: {
    lede: 'Domain 1 asks whether you can set direction for security from the top of the organisation: who decides, what the strategy is for, and how the board knows it is working.',
    decisions: [
      'Who owns a security decision: the board, executive management, a business owner or the security function.',
      'How the security strategy supports business objectives and the stated risk appetite.',
      'Which governance structures, roles and policies make that strategy stick across business units.',
      'How you show the board that security investment is delivering value.'
    ],
    concepts: [
      ['1A Enterprise governance', 'Organizational purpose and culture; legal, regulatory and contractual requirements; organizational structures, roles and responsibilities.'],
      ['1B Information security strategy', 'Strategy development, enterprise architecture, governance frameworks and standards, and strategic planning: budgets, resources and business cases.'],
      ['Enterprise architecture in the 2026 outline', 'ISACA’s update adds enterprise architecture to this domain (1B). Expect questions on how security takes part in enterprise architecture governance, so new initiatives cannot bypass it.'],
      ['Policy hierarchy', 'Policies state management intent and need senior endorsement; standards, procedures and guidelines carry the detail.']
    ],
    mistakes: [
      'Answering as the engineer who would fix the issue, instead of the manager who makes sure the right person decides.',
      'Choosing a framework or tool when the question is about alignment, ownership or support from leadership.',
      'Treating compliance with a regulation as the goal of the strategy rather than one input to it.'
    ],
    scenarios: [
      { id: 'cism-d1-g0002', note: 'The board gave two appetites, and the strategy has to honour both. Waiting for every control (A) ignores the appetite for growth, focusing only on growth (B) breaches the low appetite for data exposure, and uniform controls (C) ignore that the two areas carry different risk.' },
      { id: 'cism-d1-g0020', note: 'A policy states management intent, so visible support from senior management is what gives it force. Technical review (B), read receipts (C) and template wording (D) improve the document but do not make people follow it.' }
    ],
    checklist: [
      'I can name who is accountable for security governance and who is responsible for running it.',
      'I can explain how a security strategy traces back to business objectives and risk appetite.',
      'I can describe what a business case for a security investment needs to show.',
      'I know how security takes part in enterprise architecture governance.',
      'I can tell a policy from a standard, a procedure and a guideline.'
    ]
  },
  2: {
    lede: 'Domain 2 tests how you find, judge and respond to information risk in business terms, so leaders can make informed choices within their risk appetite.',
    decisions: [
      'Which risk assessment approach fits the organisation’s data, time and maturity.',
      'Whether to mitigate, transfer, avoid or accept a risk, and who has the authority to accept it.',
      'How threat and vulnerability information changes the likelihood you assign.',
      'How risk is monitored and reported so owners act on it.'
    ],
    concepts: [
      ['2A Risk identification and assessment', 'Emerging risk and the threat landscape, vulnerability and control deficiency analysis, and risk assessment and analysis.'],
      ['2B Risk response', 'Risk treatment and response options, risk and control ownership, and risk monitoring and reporting.'],
      ['Risk appetite and tolerance', 'The level of risk leadership will accept; it is the yardstick for every treatment decision.'],
      ['Residual risk', 'What remains after controls; the risk owner, not the security team, accepts it.']
    ],
    mistakes: [
      'Picking “mitigate” by reflex. Avoiding, transferring or formally accepting a risk is often the better business decision.',
      'Letting the security team accept risk on behalf of the business.',
      'Jumping to controls before the risk has been assessed.'
    ],
    scenarios: [
      { id: 'cism-d2-g0046', note: 'With little loss data and little time, a qualitative assessment gives leadership a ranked view quickly. Annualised loss expectancy for every asset (A) needs data the organisation does not have, a peer’s ratings (B) do not reflect this organisation, and waiting (C) leaves risk unmanaged.' },
      { id: 'cism-d2-g0092', note: 'When the cost of treatment exceeds the benefit and residual risk would still exceed appetite, not doing the activity is the sound choice. Extra controls (A) still leave risk above appetite, insurance (C) may not cover regulatory penalties and does not make the service compliant, and acceptance (D) would breach the appetite the board set.' }
    ],
    checklist: [
      'I can choose between qualitative and quantitative analysis and say why.',
      'I can explain the four treatment options with a business example of each.',
      'I know who owns a risk, who owns a control, and who may accept residual risk.',
      'I can explain how threat intelligence and vulnerability data feed likelihood.',
      'I can describe a risk report a board would actually read.'
    ]
  },
  3: {
    lede: 'Domain 3 is the largest share of the exam. It covers building and running the security program: the resources, controls, third parties, awareness and metrics that turn strategy into results.',
    decisions: [
      'How program resources, frameworks and controls are chosen and justified.',
      'When and how security requirements are built into projects, acquisitions and supplier contracts.',
      'How awareness and training change behaviour, and how you measure that.',
      'Which metrics show that the program is effective, not just busy.'
    ],
    concepts: [
      ['3A Program development', 'Information security architecture, program resources (people, process, technology), standards and frameworks, policies, standards, procedures and guidelines, asset identification and classification, control design and selection, and program metrics.'],
      ['3B Program management', 'Control implementation and integration, control testing and evaluation, awareness and training, management of external services (suppliers, third and nth parties), and metrics, communications and reporting.'],
      ['Security in the life cycle', 'Requirements are cheapest and most effective when set early: in design, in procurement and before a contract is signed.'],
      ['Shared responsibility', 'Cloud and outsourced services move tasks to a provider, but accountability for data and access stays with the organisation.']
    ],
    mistakes: [
      'Choosing a control that monitors a problem when another option removes it.',
      'Adding security after go-live or after signature, when leverage is gone.',
      'Measuring activity (courses completed, scans run) instead of outcomes (behaviour, risk reduced).'
    ],
    scenarios: [
      { id: 'cism-d3-g0262', note: 'Requirements, clauses and certifications should follow from what is at stake, so the risk assessment comes first. An audit clause (A), draft clauses (B) and a certification demand (C) are all reasonable later steps, but without the assessment you do not know which ones matter.' },
      { id: 'cism-d3-g0027', note: 'Information security architecture (3A1 in the 2026 outline) starts from requirements: what the business needs, which assets are critical and how much risk it accepts. Penetration testing (A) needs something to test, and choosing products (B) or writing configuration baselines (C) are design steps that depend on those requirements.' }
    ],
    checklist: [
      'I can list the parts of a security program and how each is resourced.',
      'I can explain where security requirements go in procurement and contracts.',
      'I can design an awareness program and name a behaviour-based metric for it.',
      'I can explain control testing and how its results reach management.',
      'I can say which cloud responsibilities stay with the customer in IaaS, PaaS and SaaS.',
      'I can explain how an information security architecture supports the program (3A1 in the 2026 outline).'
    ]
  },
  4: {
    lede: 'Domain 4 covers being ready for incidents and handling them: plans, roles and escalation, then containment, recovery, communication and the lessons that follow.',
    decisions: [
      'When an event becomes an incident, and when it is escalated to senior management.',
      'Who decides on business-impacting actions such as taking a service offline.',
      'How containment, eradication and recovery are sequenced without losing evidence or scope.',
      'How recovery objectives from the business impact analysis drive continuity and recovery choices.'
    ],
    concepts: [
      ['4A Incident management readiness', 'The incident response plan, business impact analysis, business continuity and disaster recovery plans, incident classification, and incident management training, testing and evaluation.'],
      ['4B Incident management operations', 'Tools and techniques, investigation and evaluation, containment methods, response communications (reporting, notification, escalation), eradication and recovery, and post-incident review.'],
      ['Recovery objectives', 'RTO and RPO come from the business impact analysis and decide which recovery and continuity options are appropriate.'],
      ['Post-incident review', 'Lessons count only when actions are owned, tracked and closed.']
    ],
    mistakes: [
      'Rushing to eradicate before the scope is known, which tips off an attacker who still has a foothold.',
      'Letting the technical team make a business decision about downtime or disclosure.',
      'Choosing a recovery site on cost or convenience instead of the recovery time objective.'
    ],
    scenarios: [
      { id: 'cism-d4-g0031', note: 'Escalation should follow predefined thresholds based on business impact, agreed before the incident. Counting systems (A) or rating technical severity (B) can miss business impact, and the lead’s preference (C) is not a criterion.' },
      { id: 'cism-d4-g0184', note: 'The recovery time objective tells you how quickly the process must be back, and so which kind of site can meet it. Distance (A), cost (B) and seats (C) matter only among options that already meet the RTO.' }
    ],
    checklist: [
      'I can explain the difference between incident response, business continuity and disaster recovery plans.',
      'I can say how a business impact analysis sets RTO and RPO.',
      'I know who declares an incident, who escalates it and who approves business-impacting actions.',
      'I can sequence containment, eradication and recovery and explain why the order matters.',
      'I can describe a post-incident review that leads to closed actions.'
    ]
  }
};

/** Editorial guides at /cism/guides/<slug>.html. Body HTML uses ../ for /cism/ and ../../ for the site root. */
export const GUIDES = [
  {
    slug: 'think-like-a-cism-manager',
    title: 'How to think like a CISM manager',
    metaTitle: 'Think Like a CISM Manager: 7 Habits for Scenario Questions',
    description: 'Why technically correct answers lose on CISM, and seven management habits that pick the best answer: business first, ownership, sequence, root cause and more.',
    intent: 'CISM manager mindset',
    lede: 'Most wrong answers on CISM are not wrong technically. They are what an engineer would do. The exam asks what an information security manager would do, and that usually means making sure the right person decides with the right information.',
    body: `
      <h2>Why good engineers miss CISM questions</h2>
      <p>Picture a ransomware alert at 02:00. An engineer isolates hosts, pulls images and starts rebuilding. A security manager does some of that too, but first makes sure the incident is declared, the business owner knows the impact, and the response follows the plan everyone agreed. On the exam, both sets of actions look sensible. The manager’s answer is the one that scores.</p>
      <h2>Seven habits that pick the best answer</h2>
      <ol>
        <li><strong>Start from the business objective.</strong> Ask what the organisation is trying to achieve and what risk it is willing to take. An answer that protects data but blocks the objective is rarely best.</li>
        <li><strong>Put the decision with its owner.</strong> Business owners accept business risk. Security advises, recommends and escalates. Watch for options where security or IT decides alone.</li>
        <li><strong>Get the sequence right.</strong> Assess before you treat, scope before you eradicate, set requirements before you sign. Many questions are really asking what comes first.</li>
        <li><strong>Fix the cause, not the symptom.</strong> If the same problem keeps recurring, look for the governance gap behind it: a missing owner, process or gate.</li>
        <li><strong>Prefer controls that remove exposure.</strong> Removing standing privilege beats reviewing it more often. Enabling a safe tool beats blocking an unsafe one.</li>
        <li><strong>Use what was agreed in advance.</strong> Plans, thresholds, policies and risk appetite exist so decisions under pressure are not improvised.</li>
        <li><strong>Measure outcomes.</strong> Choose metrics that show behaviour changed or risk fell, not that activity happened.</li>
      </ol>
      <h2>Worked example</h2>
      <p>This question appears on our <a href="../containment.html">containment practice page</a>. Read it as a manager before you open the answer.</p>
      {{sample:cism-d4-g0095}}
      <p>Three of the four options name someone with relevant knowledge. Only one names the person who owns the consequence. That is the pattern to look for.</p>
      <p>These are tendencies, not rules. Sometimes the technical option is the best answer, for example when the question asks what control to implement and the business decision has already been made. Read what the question actually asks.</p>
      <h2>Habits that cost marks</h2>
      <ul>
        <li>Picking the most technical option because it sounds most thorough.</li>
        <li>Picking “report it to the regulator” or “call law enforcement” as the first step without a reason in the question.</li>
        <li>Picking an option that is correct in general but does not answer the question that was asked.</li>
      </ul>
      <h2>Practise the habit</h2>
      <p>Each domain page has worked scenarios with the reasoning for every option: <a href="../domain-1/">governance</a>, <a href="../domain-2/">risk management</a>, <a href="../domain-3/">the security program</a> and <a href="../domain-4/">incident management</a>. Then read <a href="first-best-most-questions.html">how to answer FIRST, BEST and MOST questions</a>.</p>`
  },
  {
    slug: 'first-best-most-questions',
    title: 'CISM FIRST, BEST, MOST and PRIMARY questions',
    metaTitle: 'CISM FIRST vs BEST vs MOST vs PRIMARY Questions Explained',
    description: 'How to read CISM qualifier words: FIRST asks for sequence, BEST for the strongest option, MOST for degree, PRIMARY for main purpose. Method and examples.',
    intent: 'CISM FIRST BEST MOST questions',
    lede: 'On CISM, several options are often true. The qualifier word tells you which kind of “right” the examiner wants. Read it before you read the options.',
    body: `
      <h2>What each word asks for</h2>
      <table class="facts">
        <thead><tr><th scope="col">Word</th><th scope="col">What it asks</th><th scope="col">Test the options with</th></tr></thead>
        <tbody>
          <tr><th scope="row">FIRST</th><td>Sequence. Several options may be needed eventually.</td><td>Which step does every other step depend on?</td></tr>
          <tr><th scope="row">BEST</th><td>The strongest choice overall, often the most complete or the one that addresses the root cause.</td><td>Which option would still be right if I could do only one thing?</td></tr>
          <tr><th scope="row">MOST (likely, important, effective)</th><td>Degree. All options may help; one helps more.</td><td>Which option changes the outcome the question cares about the most?</td></tr>
          <tr><th scope="row">PRIMARY</th><td>The main purpose or reason, not a side benefit.</td><td>Why does this thing exist in the first place?</td></tr>
          <tr><th scope="row">GREATEST concern or risk</th><td>The weakness with the largest consequence.</td><td>If this one is wrong, what else falls apart?</td></tr>
        </tbody>
      </table>
      <h2>A four-step method</h2>
      <ol>
        <li><strong>Underline the qualifier and the subject.</strong> “What should the information security manager do FIRST?” is a different question from “What is the BEST control?”</li>
        <li><strong>Find the role.</strong> Is the question asking what the manager, the board or the business owner should do?</li>
        <li><strong>Remove options that are false or out of scope.</strong> There are usually one or two.</li>
        <li><strong>Apply the qualifier to what is left.</strong> For FIRST, look for the step the others depend on, often an assessment, an analysis or a check of policy. For BEST, prefer the option that removes the cause. For PRIMARY, prefer the core purpose.</li>
      </ol>
      <p>None of these is a fixed rule. An assessment is not always first: during an active incident, containing the damage can come before a full analysis. And the longest or most detailed option is not more likely to be right.</p>
      <h2>FIRST: sequence decides</h2>
      {{sample:cism-d3-g0262}}
      <p>All four options are things a manager might do with a new outsourcing provider. The risk assessment comes first because it decides which of the others are needed.</p>
      <h2>MOST: degree decides</h2>
      {{sample:cism-sim-008}}
      <p>Every option reduces leakage a little. The sanctioned service reduces it most because it removes the reason people used public tools.</p>
      <h2>Common traps</h2>
      <ul>
        <li><strong>The eventually-correct answer on a FIRST question.</strong> It is a good step, just not the first one.</li>
        <li><strong>The partial answer on a BEST question.</strong> It fixes part of the problem when another option fixes all of it.</li>
        <li><strong>The side benefit on a PRIMARY question.</strong> Hashing a forensic image shows integrity; it does not prove who did it.</li>
      </ul>
      <p>More on the reasoning behind the right role in <a href="think-like-a-cism-manager.html">how to think like a CISM manager</a>.</p>`
  },
  {
    slug: '30-day-study-plan',
    title: 'A realistic 30-day CISM study plan',
    metaTitle: '30-Day CISM Study Plan: Weekly Tasks, Mocks and Review Days',
    description: 'An illustrative 30-day CISM plan: domain focus by week, daily practice targets, two quick mocks, review days and how to adjust it to your experience.',
    intent: 'CISM 30 day study plan',
    lede: 'This plan is illustrative. It suits someone who already works in security and can study about 60–90 minutes a day. If you are newer to management work, stretch it to six or eight weeks.',
    body: `
      <h2>Before day 1</h2>
      <ul>
        <li>Read the official <a href="https://www.isaca.org/credentialing/cism/cism-exam-content-outline" rel="noopener">CISM exam content outline</a> and the ISACA review materials you plan to use.</li>
        <li>Answer 25 mixed questions without preparing. Note which domain hurts most. That is your baseline, not a forecast.</li>
        <li>Set your exam date in the app so the daily target adjusts as the date gets closer.</li>
      </ul>
      <h2>Week 1: governance and the manager’s point of view</h2>
      <ul>
        <li>Days 1–2: read <a href="think-like-a-cism-manager.html">how to think like a CISM manager</a> and <a href="first-best-most-questions.html">FIRST, BEST and MOST questions</a>. Do 20 questions a day.</li>
        <li>Days 3–6: <a href="../domain-1/">Domain 1, governance</a>. 25 questions a day, reading every explanation, including the ones you got right.</li>
        <li>Day 7: review day. Redo every question in your mistake notebook. Write one line per miss: what did the examiner want?</li>
      </ul>
      <h2>Week 2: risk management</h2>
      <ul>
        <li>Days 8–12: <a href="../domain-2/">Domain 2, risk management</a>. 25–30 questions a day. Focus on who accepts risk and which treatment fits.</li>
        <li>Day 13: first <strong>quick mock</strong> (25 questions, timed). Compare the domain breakdown with your baseline.</li>
        <li>Day 14: review day, mistakes only.</li>
      </ul>
      <h2>Week 3: the security program</h2>
      <ul>
        <li>Days 15–20: <a href="../domain-3/">Domain 3, the security program</a>. It is the largest domain, so give it six days and 30 questions a day.</li>
        <li>Day 21: review day.</li>
      </ul>
      <h2>Week 4: incident management and consolidation</h2>
      <ul>
        <li>Days 22–25: <a href="../domain-4/">Domain 4, incident management</a>. 30 questions a day.</li>
        <li>Day 26: second <strong>quick mock</strong>. Note the domain you score lowest in.</li>
        <li>Days 27–28: focused practice on that weakest domain, plus spaced repetition.</li>
        <li>Day 29: light review of your mistake notebook. No new material.</li>
        <li>Day 30: rest, or exam day if you booked it.</li>
      </ul>
      <h2>Adjusting the plan</h2>
      <ul>
        <li>If a quick mock shows one domain well below the others, move a review day to that domain.</li>
        <li>If you get many questions right for the wrong reason, slow down and rate your confidence before you answer.</li>
        <li>A practice score is not a forecast of your exam result. Our questions are original, so they do not match the real exam’s difficulty or scoring.</li>
      </ul>
      <p>Start with today’s questions: <a href="../../daily/cism/">the CISM daily quiz</a>, ten new questions every day across all domains.</p>`
  },
  {
    slug: 'cism-exam-outline-2026',
    title: 'The 2026 CISM exam outline: what changed and how to prepare',
    metaTitle: 'CISM Exam Outline 2026: What Changed and How to Prepare',
    description: 'The updated CISM exam has been available since 3 November 2026. What ISACA says changed, kept apart from our practical advice on how to prepare.',
    intent: 'CISM exam outline changes 2026',
    lede: 'ISACA published an update to the CISM exam content outline on 10 September 2026. The updated exam has been available since 3 November 2026. Below, what ISACA states is kept apart from our preparation advice.',
    body: `
      <h2>What ISACA states</h2>
      <ul>
        <li>Updated CISM exam preparation materials were released on 1 September 2026, and the updated exam became available on 3 November 2026.</li>
        <li>The four domains stay the same. The weights are now: Domain 1, Information Security Governance, 18%; Domain 2, Information Security Risk Management, 20%; Domain 3, Information Security Program, 33%; Domain 4, Incident Management, 29%.</li>
        <li>The exam puts greater emphasis on information security strategy and program development.</li>
        <li>It adds two content areas: enterprise architecture and information security architecture.</li>
      </ul>
      <p>Source: <a href="https://www.isaca.org/about-us/newsroom/press-releases/2026/isaca-updates-cism-exam-content-outline-factoring-in-todays-technologies-security-responsibilities" rel="noopener">ISACA press release, 10 September 2026</a>, and the <a href="https://www.isaca.org/credentialing/cism/cism-exam-content-outline" rel="noopener">exam content outline</a>. ISACA describes the weight change as slight. We do not list the previous weights here because the release does not state them.</p>
      <h2>Our preparation advice</h2>
      <p>This part is opinion, based on the outline, not on knowledge of actual exam items.</p>
      <ul>
        <li><strong>Learn where architecture sits.</strong> Enterprise architecture is now part of strategy (Domain 1) and information security architecture part of program development (Domain 3). Expect manager-level questions, such as how security joins enterprise architecture governance and who approves designs, rather than detail of every framework.</li>
        <li><strong>Give Domain 3 the most time.</strong> At 33% it is the largest domain, and program development now gets more emphasis.</li>
        <li><strong>Check your study materials’ date.</strong> Materials written before September 2026 may not cover the architecture content.</li>
      </ul>
            <h2>Enterprise architecture and information security architecture</h2>
      <p>The outline names both, in different domains:</p>
      <ul>
        <li><strong>Enterprise architecture</strong> is part of Domain 1, under information security strategy (1B). The question there is governance: how security takes part in the organisation’s enterprise architecture, so that new initiatives cannot bypass security design.</li>
        <li><strong>Information security architecture</strong> is part of Domain 3, under program development (3A). The question there is building the program: deriving security architecture from business requirements and risk, and using it to design and select controls.</li>
      </ul>
      <p>Practice questions on this site are each filed under one domain. Questions that touch architecture are filed by what they mainly test, so some sit under governance and others under the program; mappings are reviewed as the bank is updated. See <a href="../domain-1/">Domain 1, governance</a>, <a href="../domain-3/">Domain 3, the security program</a> and the <a href="../security-architecture.html">security architecture practice questions</a>.</p>`
  }
];

/** Short opening notes for topic pages that already rank, keyed by exam/slug. Kept in each page's existing intent. */
export const TOPIC_NOTES = {
  'cc/non-repudiation-and-digital-signatures': {
    note: 'A digital signature supports non-repudiation by providing evidence of who signed a document and whether it has changed. Suppose a buyer signs a purchase order with a private key. If someone changes the quantity from 10 to 100, verification with the corresponding public key fails. A shared signing key weakens the evidence about who signed. To keep the order confidential, the buyer also needs encryption.',
    guide: { href: 'logging-and-monitoring-of-identity-and-access-activity.html', label: 'How access logs help trace a disputed action' },
    section: `
      <h2>Hash, MAC and digital signature compared</h2>
      <p>All three help show that data has not changed. Only a digital signature also gives evidence of who produced it that the sender cannot easily deny.</p>
      <div class="table-wrap">
      <table class="facts compare">
        <caption>What each technique provides</caption>
        <tr><th scope="col">Technique</th><th scope="col">Key used</th><th scope="col">Integrity</th><th scope="col">Authentication of the sender</th><th scope="col">Non-repudiation</th></tr>
        <tr><th scope="row">Hash</th><td>None</td><td>Yes, if the hash itself is protected</td><td>No. Anyone can compute it.</td><td>No</td></tr>
        <tr><th scope="row">MAC</th><td>One shared secret key</td><td>Yes</td><td>Yes, but only to the other holder of the key</td><td>No. Either key holder could have produced the tag.</td></tr>
        <tr><th scope="row">Digital signature</th><td>Sender’s private key to sign, matching public key to verify</td><td>Yes</td><td>Yes, to anyone with the public key</td><td>Yes, if only the sender controls the private key</td></tr>
      </table>
      </div>
      <h3>Worked example: who signs, who verifies</h3>
      <ol>
        <li>Priya, a buyer, finishes a purchase order for 10 units. Her software hashes the order to produce a short digest.</li>
        <li>Her software signs that digest with <strong>her private key</strong>. Only she holds this key. She sends the order and the signature to Sam, a supplier.</li>
        <li>Sam verifies with <strong>Priya’s public key</strong>, taken from a certificate that a trusted authority issued to her. He hashes the order he received and checks the result against the signature.</li>
        <li>If the digests match, the order has not changed and Priya’s key signed it. If someone had changed the quantity to 100, they would not match and the check would fail.</li>
      </ol>
      <p>If Priya later claims she never sent the order, Sam can point to a signature that only her private key could have produced. That is non-repudiation, and it holds only while she kept the key private. The order itself was readable in transit. Keeping it confidential would take encryption as well.</p>
      <p>A MAC could not settle that dispute. Sam holds the same secret key, so he could have created the tag himself.</p>`
  },
  'aaia/use-of-generative-ai-by-auditors': {
    note: 'Auditors can use generative AI to flag gaps in evidence. Suppose an AI summary says a supplier contract lacks a right-to-audit clause. Before reporting a gap, check the signed contract, its schedules and any amendments. The clause may appear under “inspection rights”. Use an approved tool and remove confidential details the task does not require. The auditor remains responsible for the finding.',
    guide: { href: 'human-oversight.html', label: 'When an AI-assisted decision needs human oversight' }
  },
  'cc/risk-treatment-options': {
    note: 'A supplier stores customer records. If those records leak, the business could face recovery costs. Compare four decisions about that same exposure.',
    guide: { href: 'third-party-and-vendor-risk-management.html', label: 'How to assess risk when using a supplier' },
    section: `
      <h2>Which risk treatment did the owner choose?</h2>
      <table class="facts">
        <caption>Four responses to a supplier data leak risk</caption>
        <tr><th scope="col">Choice</th><th scope="col">Action</th><th scope="col">What changes</th></tr>
        <tr><th scope="row">Avoid</th><td>Keep customer records out of the service.</td><td>The supplier no longer holds those records.</td></tr>
        <tr><th scope="row">Mitigate</th><td>Restrict access to staff who need it.</td><td>Fewer people can disclose the records.</td></tr>
        <tr><th scope="row">Transfer</th><td>Buy insurance covering specified recovery costs.</td><td>The insurer bears part of the loss. The business still has to protect the records.</td></tr>
        <tr><th scope="row">Accept</th><td>The authorised owner approves the remaining risk within agreed limits.</td><td>The owner retains the exposure and sets a review date.</td></tr>
      </table>`
  },
  'aaism/training': {
    note: 'Role-based AI literacy training starts with the decisions people make at work. Give a support agent a sample customer complaint to summarise safely. Ask a developer to spot sensitive data in a test log. To measure learning, repeat the exercise with unfamiliar examples and compare the percentage handled correctly. Attendance tells you who took the course. The follow-up shows who can apply it.',
    guide: { href: 'ai-program-metrics.html', label: 'AI program metrics that show a change in behaviour' }
  },
  'aaism/ai-risk-appetite': {
    note: 'AI risk appetite describes how much risk an organisation is willing to take to achieve a goal. Risk tolerance turns that choice into an operating limit. A retailer might accept occasional routing errors to speed up support, but set a limit of two misrouted tickets per 100. If five go astray, escalate to the risk owner and use manual routing while investigating. The threshold is specific to this example.',
    guide: { href: 'ai-policies.html', label: 'How AI policies translate risk decisions into rules' }
  },
  'aaism/ethical-ai-principles': {
    note: 'A hiring tool rejects an applicant. Transparency means disclosing how the tool was used. Explainability means giving the applicant a reason, such as a missing qualification. To assess fairness, compare how often the tool wrongly rejects qualified candidates across groups. If the tool missed a qualification on the CV, the applicant also needs a way to correct the record and request human review.',
    guide: { href: 'bias-and-fairness-risk-measurement-and-mitigation.html', label: 'How to measure and reduce bias in AI decisions' }
  },
  'cism/third-party-and-vendor-risk-assessment-and-due-diligence': {
    note: 'On CISM, third-party questions are about timing and leverage. Assess the risk of the data and access involved first, build security requirements into selection and the contract, and keep monitoring after signature. Accountability for the data stays with your organisation even when the work moves to the vendor.',
    guide: { href: 'guides/first-best-most-questions.html', label: 'How to answer FIRST questions on vendor risk' }
  },
  'cism/security-awareness-and-training-program-design-and-measurement': {
    note: 'Awareness questions on CISM test whether a program changes behaviour, not whether people completed a course. Expect choices between activity measures, such as completion rates, and outcome measures, such as reporting rates or repeat-failure rates in phishing tests.',
    guide: { href: 'guides/think-like-a-cism-manager.html', label: 'Why CISM prefers outcome metrics' }
  },
  'cism/network': {
    note: 'Network questions on CISM stay at the manager’s level: which architecture decision reduces risk, such as segmentation, zero trust access or secure remote access, and who should approve it. Questions usually turn on which option limits the impact of a compromise rather than on protocol detail.',
    guide: { href: 'guides/think-like-a-cism-manager.html', label: 'How to think like a CISM manager' }
  },
  'cism/strategy': {
    note: 'Strategy questions ask how security supports business objectives and the board’s risk appetite. The best answer usually starts from what the business is trying to achieve, then shows how security enables it within the appetite.',
    guide: { href: 'guides/think-like-a-cism-manager.html', label: 'How to think like a CISM manager' }
  },
  'cgeit/investment-portfolio-management-and-prioritization': {
    note: 'For CGEIT, portfolio questions are about choosing and ranking IT-enabled investments by the value they bring to the enterprise, then managing them as a whole across their life. Look for answers that use agreed criteria and business cases rather than the loudest sponsor or the lowest cost.'
  },
  'cgeit/vendor-selection': {
    note: 'CGEIT vendor-selection questions test governance of the decision: clear requirements and evaluation criteria agreed before proposals arrive, a fair process, and a choice that fits business objectives and risk, not only price.'
  },
  'aaia/ai-risk-treatment': {
    note: 'For AAIA, AI risk treatment questions are seen from the auditor’s side: whether the organisation chose a treatment that fits its risk appetite, whether the controls address AI-specific risks such as model drift or harmful output, and whether residual risk was accepted by the right owner.'
  },
  'aaia/generative-ai-and-llm-risks': {
    note: 'A support assistant drafts replies from customer tickets. To audit it, match each potential failure to evidence that would reveal it.',
    guide: { href: 'ai-risk-treatment.html', label: 'How to assess residual AI risk' },
    section: `
      <h2>Three generative AI risks and the evidence to check</h2>
      <table class="facts">
        <caption>Audit examples for a support assistant</caption>
        <tr><th scope="col">Risk</th><th scope="col">What went wrong</th><th scope="col">Evidence to review</th></tr>
        <tr><th scope="row">Hallucination</th><td>The draft promises a refund outside the published policy.</td><td>Compare sampled replies with the policy version in force on that date.</td></tr>
        <tr><th scope="row">Data leakage</th><td>A reply includes details from another customer’s ticket.</td><td>Review permission tests with synthetic accounts and the records each could retrieve.</td></tr>
        <tr><th scope="row">Prompt injection</th><td>The assistant treats a quoted instruction in an attachment as an authorised request.</td><td>Check whether tests confirm that retrieved content cannot authorise an action.</td></tr>
      </table>
      <p>A reviewer catches an invented refund policy before sending the reply. That shows the review helped in one case. To assess the control across the service, include a sample of replies that reviewers approved unchanged.</p>`
  },
  'ccsp/cloud-computing-characteristics-and-service-capabilities': {
    note: 'CCSP expects you to know the essential characteristics of cloud computing, such as on-demand self-service, broad network access, resource pooling, rapid elasticity and measured service, and how responsibilities shift between IaaS, PaaS and SaaS.'
  },
  'csslp/secure-coding-standards-and-guidelines': {
    note: 'CSSLP secure-coding questions test how organisations choose, apply and enforce coding standards, for example input validation, output encoding and error handling, and how reviews and automated tools check that developers follow them.'
  },
  'ccoa/intrusion-detection-and-prevention-systems-and-signature-versus-anomaly-detection': {
    note: 'For CCOA, know the trade-off: signature detection is precise for known attacks but misses new ones, while anomaly detection can catch the unknown at the cost of more false positives. Questions often ask which to tune, where to place a sensor, or how to cut noise without losing coverage.'
  }
};

/** Search Console showed these URLs with impressions (December 2026), so they stay in the sitemap whatever their size. */
export const RANKING_URLS = [
  '/cism/third-party-and-vendor-risk-assessment-and-due-diligence.html',
  '/cism/security-awareness-and-training-program-design-and-measurement.html',
  '/cism/network.html',
  '/cism/strategy.html',
  '/cgeit/investment-portfolio-management-and-prioritization.html',
  '/cgeit/vendor-selection.html',
  '/aaia/ai-risk-treatment.html',
  '/aaia/generative-ai-and-llm-risks.html',
  '/ccsp/cloud-computing-characteristics-and-service-capabilities.html',
  '/csslp/secure-coding-standards-and-guidelines.html',
  '/ccoa/intrusion-detection-and-prevention-systems-and-signature-versus-anomaly-detection.html'
];
