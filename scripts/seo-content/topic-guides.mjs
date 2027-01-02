/**
 * Study guides for topic pages Google had crawled but not indexed (Search Console, 17 December 2026).
 * Keyed by exam/slug. Where two exams share a topic, each guide takes the angle of its own exam.
 * `label` replaces a bank topic name that means little on its own in the page title and heading.
 */
export const TOPIC_GUIDES = {
  'cc/incident-response-lifecycle-phases': {
    title: 'The phases of incident response, explained',
    intro: [
      'An incident response lifecycle puts the work in order, from getting ready to learning afterwards. The version below has six phases. Frameworks differ in how many phases they count: some join containment, eradication and recovery into one phase, so you may see four phases or five instead of six. The order and the purpose of each step stay the same, and exam questions usually ask which step comes next.'
    ],
    table: {
      head: ['Phase', 'What happens', 'Typical question clue'],
      rows: [
        ['1. Preparation', 'Write the plan, name the team, set up logging and contact lists, and run exercises', 'Before anything has gone wrong'],
        ['2. Detection and analysis', 'Notice an event, confirm whether it is an incident, judge its scope and rank its severity', 'An alert, a user report or an odd log entry'],
        ['3. Containment', 'Limit the spread, for example by isolating a host or disabling an account, while keeping evidence', 'Stop it growing, not yet fix it'],
        ['4. Eradication', 'Remove the cause: malware, attacker access, the weakness that let them in', 'Root cause removed'],
        ['5. Recovery', 'Restore systems from known-good sources, test them and watch for the problem returning', 'Back to normal service'],
        ['6. Post-incident activity', 'Review what happened, record lessons, update the plan and close the incident', 'Lessons learned, report, improvement']
      ]
    },
    extra: 'Containment, eradication and recovery are often drawn as one block, and in practice they overlap and repeat. Analysis continues throughout, because new findings can change the scope.',
    example: 'A help desk reports that one finance laptop is sending large amounts of data to an unknown address. The analyst confirms it is not a backup job, so it is an incident (detection and analysis). Moving the laptop to an isolated network segment stops the transfer and keeps its memory and disk for later (containment). Removing the malicious program and the account the attacker created, and fixing the unpatched software they used, is eradication. Rebuilding the laptop from a clean image and watching it for a week is recovery. The review meeting that finds the alert was ignored for two days is post-incident activity. Wiping the laptop first would have felt quick, but it would have destroyed the evidence.',
    tips: [
      'If the question asks what to do first and there is no plan yet, the answer belongs to preparation. If an event has just been reported, confirming it is an incident comes before containing it.',
      'Containment limits damage and eradication removes the cause. An answer that deletes malware before the spread is stopped is usually out of order.',
      'Recovery comes after eradication. Restoring a system while the attacker still has access invites a repeat.',
      'The lessons-learned review is part of the lifecycle, not an optional extra, and it feeds back into preparation.'
    ],
    links: [{ href: 'incident-response-team-roles-and-communication-plans.html', label: 'Incident response team roles and communication plans' }, { href: '../cism/incident-management-program-objectives.html', label: 'CISM: incident management program objectives' }, { href: '../cissp/incident-management-lifecycle.html', label: 'CISSP: incident management lifecycle' }]
  },

  'cc/privacy-and-data-protection-principles': {
    title: 'What is a privacy incident? A plain definition',
    intro: [
      'A privacy incident is an event that compromises the confidentiality, integrity or availability of personal data, or that breaks the rules for how personal data may be handled. Personal data means information about an identifiable person, such as a name, an email address, a health record or an account number.',
      'Every privacy incident involves personal data. A general security incident may not. Malware on a server that holds only product designs is a security incident but not a privacy incident. Both kinds follow the same response steps, and a privacy incident often adds duties on top, such as telling the people affected or a regulator.'
    ],
    table: {
      head: ['Kind of event', 'Personal data involved?', 'Why it counts'],
      rows: [
        ['Privacy incident only', 'Yes, and no attacker is needed', 'Data was used or shared against the rules, for example for a purpose people never agreed to'],
        ['Privacy and security incident', 'Yes', 'An attack or failure exposed, changed or blocked access to personal data'],
        ['Security incident only', 'No', 'Systems were harmed but no information about people was affected']
      ]
    },
    extra: 'The name matters less than the question behind it: was personal data exposed, altered, lost or misused? If so, the privacy rules apply as well as the security ones.',
    example: 'Three events in one week. First, a clinic emails a spreadsheet of appointments to the wrong recipient, so patient names reach a stranger: confidentiality of personal data is compromised. Second, a support agent browses the account of a neighbour out of curiosity, with no attack at all: the access breaks the rule that data is used only for the job, so it is a privacy incident. Third, ransomware locks a customer database so nobody can look up an account: availability of personal data is lost. In each case the first steps are the familiar ones, which are to confirm what happened, contain it and record it. While that work is under way, the privacy officer works out from the laws and contracts that apply who must be told and by when.',
    tips: [
      'If the scenario involves personal data being exposed, misused or lost, think privacy incident first. If it involves only systems or business information, it is a general security incident.',
      'A privacy incident does not need an outside attacker. Sending data to the wrong person or using it for an unapproved purpose counts.',
      'Start containment at once, but do not hold back a required notice until containment is finished. The two run in parallel. Under GDPR, a breach that must be reported goes to the regulator without undue delay and, where feasible, within 72 hours of becoming aware of it, so record when you became aware. Details not yet known can follow in phases.',
      'Confidentiality, integrity and availability all apply to personal data. Losing access to it is as much an incident as leaking it.'
    ],
    links: [{ href: 'incident-response-lifecycle-phases.html', label: 'Incident response lifecycle phases' }, { href: 'privacy-regulations-such-as-gdpr.html', label: 'Privacy regulations such as GDPR' }]
  },

  'cc/authentication-methods-and-factors': {
    title: 'Know, have or are: comparing the three authentication factors',
    intro: [
      'Authentication proves that a person is who they claim to be. Every method belongs to one of three types of factor, and CC questions often ask you to name the type or to say whether a sign-in counts as multifactor.'
    ],
    table: {
      head: ['Factor type', 'Two examples', 'A weakness'],
      rows: [
        ['Something you know', 'Password, PIN', 'Can be guessed, reused or handed to a phishing page'],
        ['Something you have', 'Hardware security key, authenticator app on a phone', 'Can be lost or stolen'],
        ['Something you are', 'Fingerprint, face scan', 'Cannot be changed if it is copied, and matching is never perfectly exact']
      ]
    },
    extra: 'Multifactor authentication (MFA) means using two or more different types of factor. Two-step verification only means the sign-in has two steps, and both steps can be the same type. A password followed by a security question is two steps, but both are something you know, so it is not MFA. A password followed by a code from an authenticator app is MFA, because it combines know and have.',
    example: 'A finance clerk signs in with a password and a PIN, and the system calls this strong authentication. Both are something you know, so one successful phishing page collects both. Replacing the PIN with an approval prompt on the clerk’s registered phone adds something they have, which is a real second factor. Adding a fingerprint scan as well would make three types, and the extra type would add cost and friction that a question about the minimum for MFA does not ask for.',
    tips: [
      'Count the types, not the steps. Two items from the same type are still single-factor.',
      'A fingerprint is something you are. A badge or a security key is something you have.',
      'Authentication supports confidentiality by limiting who can read data. How much to spend on stronger sign-in is a risk treatment decision, weighed against the harm it prevents.'
    ],
    links: [{ href: 'cia-triad.html', label: 'CIA triad' }, { href: 'risk-treatment-options.html', label: 'Risk treatment options' }]
  },

  'csslp/threat-modeling-methodologies': {
    title: 'Which threat modelling method fits which question?',
    intro: [
      'Threat modelling asks what could go wrong with a design while the design is still cheap to change. Most methods share the same start: draw how data moves, mark the trust boundaries, then look for threats where data crosses them. They differ in what they help you find.'
    ],
    table: {
      head: ['Method', 'What it is for', 'Clue in the question'],
      rows: [
        ['STRIDE', 'Sorting threats to a design into six categories', 'A data flow diagram, or a single threat to name'],
        ['PASTA', 'Seven stages that tie technical threats to business objectives and simulate attacks', 'Risk-centric, business impact, attack simulation'],
        ['LINDDUN', 'Privacy threats such as linking or identifying people', 'Personal data, privacy by design'],
        ['Attack trees', 'Breaking one attacker goal into the steps that reach it', 'One goal at the root, AND/OR branches'],
        ['DREAD', 'Scoring threats that are already known', 'Ranking, not discovery']
      ]
    },
    extra: 'Each STRIDE category breaks one security property: spoofing breaks authentication, tampering breaks integrity, repudiation breaks non-repudiation, information disclosure breaks confidentiality, denial of service breaks availability and elevation of privilege breaks authorisation.',
    example: 'A mobile app sends a transfer request to an API, which writes to a ledger. The request crosses a trust boundary between the phone and the API. Could someone pose as the user (spoofing)? Change the amount on the way (tampering)? Deny sending it later (repudiation)? Signed requests address the second question, and an audit record tied to the user addresses the third. Neither stops a flood of requests, so availability still needs its own control.',
    tips: [
      'If no model exists yet, drawing the data flows comes before listing threats or choosing controls.',
      'A model goes out of date when the design changes. Adding a new external integration is a reason to revisit it.',
      'STRIDE finds and names threats. It does not rank them, so an answer that uses it to set priorities is incomplete.'
    ],
    links: [{ href: 'data-flow-diagrams-and-trust-boundaries.html', label: 'Data flow diagrams and trust boundaries' }, { href: 'abuse-cases-and-misuse-cases.html', label: 'Abuse and misuse cases' }]
  },

  'cc/business-continuity-planning-and-testing': {
    title: 'Which continuity test type is the question describing?',
    intro: [
      'A business continuity plan is only trusted once it has been tried. Tests run from cheap and safe to realistic and risky, and exam questions usually describe a test without naming it. Match the description to the type by asking two things: did people only talk, or did systems actually run, and was live production touched?',
      'Names vary a little between sources. Read-through and walkthrough are sometimes used for the same thing, so rely on what the scenario says happens rather than on the label alone.'
    ],
    table: {
      head: ['Test type', 'What happens', 'Risk to live operations'],
      rows: [
        ['Read-through (checklist)', 'Owners read the plan alone and check that contacts, steps and resources are current', 'None'],
        ['Walkthrough', 'Plan owners step through the procedures together in a meeting to find gaps', 'None'],
        ['Tabletop exercise', 'A facilitator presents an outage scenario and the team talks through who decides and does what', 'None'],
        ['Simulation', 'A realistic scenario with some procedures actually carried out, such as staff relocating or recovery steps being run', 'Low'],
        ['Parallel test', 'Recovery systems are brought up and processing is run there while production carries on as normal', 'Low to moderate'],
        ['Full interruption', 'Production is stopped and the work moves to the recovery site', 'High']
      ]
    },
    example: 'A company runs its payroll batch on the recovery environment at the same time as on the production servers, then compares the two sets of results. Nobody is moved and production never stops, so it is not a full interruption. Systems really run at the recovery site, so it is more than a tabletop exercise. The matching test is a parallel test.',
    tips: [
      'If the scenario says people only discussed what they would do, it is a tabletop exercise or a walkthrough, whatever the stem calls it.',
      'Stopping production to prove the recovery site can carry the load is the full interruption test. Expect it to be the answer only when the stem accepts that risk.',
      'When asked which test to run first or with least risk to the business, choose the discussion-based options before the technical ones.'
    ],
    links: [{ href: 'disaster-recovery-strategies-and-site-types.html', label: 'Disaster recovery strategies and site types' }, { href: 'backup-types-and-restoration-strategies.html', label: 'Backup types and restoration strategies' }]
  },

  'pentest/authorization-letters-and-permission-to-test-documentation': {
    label: 'Authorization, scope and rules of engagement',
    title: 'Penetration test authorization: scope, rules of engagement and the permission letter',
    intro: [
      'A penetration test is only legal and safe when the right person has agreed to it in writing. Three documents do different jobs, and PenTest+ questions often ask which one answers a given problem. Written authorization should name the scope (which systems and networks may be tested), the testing windows, the techniques allowed or banned, who to call in an emergency, and how the client’s data is handled and later destroyed.'
    ],
    table: {
      head: ['Document', 'Who signs', 'What it controls', 'If it is missing'],
      rows: [
        ['Statement of work (SOW)', 'Client and testing firm', 'The commercial deal: deliverables, schedule, price and acceptance', 'No agreed deliverables, so disputes over what was bought'],
        ['Rules of engagement (ROE)', 'Client and testing firm, often with the system owners', 'How the test runs: targets, windows, allowed techniques, contacts, data handling, stop conditions', 'Testers guess at limits and can disrupt production or touch the wrong systems'],
        ['Authorization letter', 'A person with authority over the systems, such as an executive or the asset owner', 'Permission to test, in a form the tester can show if challenged', 'The tester has no proof of permission, and the work may be treated as unauthorised access']
      ]
    },
    extra: 'The signer matters. An IT contact who runs a system cannot always grant permission for systems owned by someone else, such as a cloud provider or an outsourced hosting company. Where a third party owns the target, that party’s permission or policy is needed as well. Changes to scope should be agreed in writing before the work starts, not afterwards.',
    example: 'The ROE list two subnets for an internal test. While enumerating, the tester finds a live host on a third subnet that looks like a payment system. It is not on the target list, so it is out of scope, however easy it would be to reach. The tester stops, records only what is needed to describe the discovery (address and how it was found), and tells the client contact named in the ROE. The client decides whether to add it. If it is added, the scope change is written down and signed first, and only then does testing of that host begin. Carrying on quietly would risk a legal problem and could break production.',
    tips: [
      'If a target is not on the approved list, the answer is to stop and ask the named contact. It is never to test it now and explain later.',
      'The SOW covers the commercial deal and the ROE covers how testing is done. If the stem is about techniques, windows or contacts, think ROE.',
      'Permission has to come from someone with authority over the asset. For cloud or hosted targets, check whether the provider’s own rules also apply.',
      'Scope changes need a written, signed update. A verbal “go ahead” during the test is the weaker answer.'
    ],
    links: [{ href: 'rules-of-engagement-and-statement-of-work.html', label: 'Rules of engagement and statement of work practice questions' }, { href: 'scope-types-and-target-selection.html', label: 'Scope types and target selection' }, { href: 'shared-responsibility-model-and-third-party-or-cloud-provider-testing-authorization.html', label: 'Third-party and cloud provider testing authorization' }, { href: 'password-attacks.html', label: 'Staying inside agreed limits when spraying passwords' }, { href: 'defense-evasion-and-anti-forensics.html', label: 'Why destroying client logs is normally out of scope' }]
  },

  'pentest/password-attacks': {
    title: 'Choosing a password attack during a test',
    intro: [
      'A tester picks a password attack by asking what they hold: a login page, a captured hash or a list of leaked credentials. Online attacks touch the live service, so they are slow, logged and can lock people out. Offline attacks work on captured hashes and are limited only by hardware and the hash type.'
    ],
    table: {
      head: ['What you hold', 'Attack', 'Main constraint'],
      rows: [
        ['Many usernames, no passwords', 'Password spraying: one likely password across all accounts', 'Lockout threshold and observation window'],
        ['Username and password pairs from another breach', 'Credential stuffing', 'Only works where people reuse passwords; MFA stops most of it'],
        ['NTLM hashes', 'Offline cracking (hashcat mode 1000), or pass the hash without cracking', 'Password strength limits cracking only; pass the hash works whatever the password'],
        ['A NetNTLMv2 exchange', 'Offline cracking once captured (mode 5600), or relay while the sign-in is happening', 'Cannot be passed like an NTLM hash, and cannot be relayed later'],
        ['Kerberos service tickets', 'Kerberoasting: crack the service account password offline', 'Long managed passwords defeat it']
      ]
    },
    extra: 'In hashcat, -m names the hash type and -a names the attack mode: 0 is a straight wordlist, 1 combines two lists, 3 is a mask, 6 is a wordlist plus a mask and 7 is a mask plus a wordlist. Rules (-r) change each word, for example by adding a year.',
    example: 'The rules of engagement allow spraying and the client’s policy locks an account after five failures in 30 minutes. A tester tries one password per account, waits longer than 30 minutes and tries the next. Ten quick guesses against one account would have locked out a real user and stopped the test for a reason that has nothing to do with security.',
    tips: [
      'Read -m and -a separately. Many wrong answers describe the other flag.',
      'One password across many accounts is spraying. Many passwords against one account is brute force. Known pairs are stuffing.',
      'If the scenario mentions lockouts or production users, the best answer usually respects the agreed limits before it aims for speed.'
    ],
    links: [{ href: 'authentication-and-kerberos-attacks.html', label: 'Authentication and Kerberos attacks' }, { href: '../secplus/password-attacks.html', label: 'How the same attacks look in the logs (Security+)' }]
  },

  'cism/ea': {
    label: 'Enterprise architecture (EA)',
    title: 'What enterprise architecture means for a security manager',
    intro: [
      'Enterprise architecture (EA) describes how an organisation’s processes, information, applications and technology fit together, now and in the planned future. Security architecture is part of that picture. On CISM you are not asked to draw it. You are asked to use it to keep security aligned with the business and to see the effect of a change before it happens.'
    ],
    table: {
      head: ['Architecture view', 'Question it answers', 'Security use'],
      rows: [
        ['Business', 'Which processes and goals depend on this?', 'Ties protection to what matters most'],
        ['Data', 'What information exists and where does it flow?', 'Classification and ownership'],
        ['Application', 'Which systems exchange that information?', 'Dependencies and trust between systems'],
        ['Technology', 'What does it run on?', 'Standards, platforms and technical controls']
      ]
    },
    extra: 'A logical design shows services, data flows and relationships without naming products. A physical design names the platforms and hardware. If a question says no product has been chosen, the logical view is the one that fits.',
    example: 'A business unit wants to buy a customer portal outside the approved platforms. The architecture shows that three billing processes read the same customer data. That turns a product debate into a business one: the unit can see which processes are exposed, the architect can propose an approved pattern, and any exception goes to the risk owner with the facts attached.',
    tips: [
      'Prefer answers that align security with the existing architecture over answers that build a separate security design.',
      'Architecture informs a decision. The business owner still makes the risk decision.',
      'Before retiring or replacing a system, look for the view that shows dependencies.'
    ],
    links: [{ href: 'strategy.html', label: 'Security strategy' }, { href: 'governance.html', label: 'Security governance' }]
  },

  'pentest/defense-evasion-and-anti-forensics': {
    title: 'Evasion techniques and the evidence they leave',
    intro: [
      'PenTest+ expects you to recognise how attackers avoid detection and to know what each technique leaves behind. The second half matters as much as the first, because your report has to help the client detect the same behaviour next time.'
    ],
    table: {
      head: ['Technique', 'What it does', 'Evidence that remains'],
      rows: [
        ['Living off the land', 'Uses signed tools already on the system, such as certutil or rundll32', 'Unusual command lines and parent processes'],
        ['Clearing event logs', 'Removes local history', 'Event ID 1102 for the Security log, and copies already forwarded to the SIEM'],
        ['Timestomping', 'Changes file times to blend in', 'Mismatch between $STANDARD_INFORMATION and $FILE_NAME times in the MFT'],
        ['Obfuscation or packing', 'Hides code from static inspection', 'High entropy, few readable strings, script block logs after decoding'],
        ['In-memory execution', 'Avoids writing a file to disk', 'Memory images, process injection alerts, network connections']
      ]
    },
    example: 'On an authorised test, a tool was copied to a server and its timestamps were altered. The tester records the original values, the file’s hash and the time of the change, then restores the file or removes it during cleanup. The report explains that comparing the two sets of NTFS timestamps would have exposed the change. The client gets a detection idea as well as a finding.',
    tips: [
      'Clearing a log is itself an event. “No trace” answers are rarely right.',
      'Destroying client logs is normally outside the rules of engagement. Check the scope before choosing an action that removes evidence.',
      'If a question stresses application control, look for a signed, built-in binary.'
    ],
    links: [{ href: 'cleanup-and-restoration-activities.html', label: 'Cleanup and restoration' }, { href: 'command-and-control.html', label: 'Command and control' }]
  },

  'cysa/cvss-scoring': {
    title: 'Reading a CVSS vector and adjusting it for your environment',
    intro: [
      'A CVSS base score describes how severe a vulnerability is in general. An analyst’s job is to read the vector behind the number, then add what is known about exploitation and about the affected asset. The vector tells you more than the score.'
    ],
    table: {
      head: ['Base metric (v3.1)', 'Values, worst first', 'Plain question'],
      rows: [
        ['Attack Vector (AV)', 'Network, Adjacent, Local, Physical', 'From how far away?'],
        ['Attack Complexity (AC)', 'Low, High', 'Does it need special conditions?'],
        ['Privileges Required (PR)', 'None, Low, High', 'Is a login needed first?'],
        ['User Interaction (UI)', 'None, Required', 'Must somebody else act?'],
        ['Scope (S)', 'Changed, Unchanged', 'Does it reach beyond the vulnerable component’s authority?'],
        ['Impact (C, I, A)', 'High, Low, None', 'What is lost?']
      ]
    },
    extra: 'Severity bands in v3.1 are None 0.0, Low 0.1–3.9, Medium 4.0–6.9, High 7.0–8.9 and Critical 9.0–10.0. Temporal metrics cover exploit maturity, available fixes and confidence in the report. Environmental metrics cover your own asset. CVSS v4.0 renames the temporal group to Threat, drops Scope in favour of separate impact on subsequent systems, and adds Attack Requirements.',
    example: 'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N scores 7.5: anyone on the network can read everything the component holds, but cannot change or stop it. AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H scores 7.8, slightly higher, yet the attacker already needs an account on the machine. If the first sits on an internet-facing customer database and the second on an isolated lab host, the lower score comes first.',
    tips: [
      'New exploit code changes the temporal (threat) metrics. It never changes the base score.',
      'Asset importance belongs in the environmental metrics, through the confidentiality, integrity and availability requirements.',
      'Scope describes crossing a security authority. High impact on its own does not mean scope has changed.'
    ],
    links: [{ href: 'mitigation-and-remediation.html', label: 'Mitigation and remediation' }, { href: '../pentest/cvss-scoring.html', label: 'CVSS with EPSS and KEV, from a tester’s view (PenTest+)' }, { href: '../tools/cvss-calculator.html', label: 'Free CVSS v3.1 calculator' }]
  },

  'pentest/cvss-scoring': {
    title: 'CVSS, EPSS and KEV: deciding what to report first',
    intro: [
      'A scanner can return hundreds of findings with a Critical label. A useful penetration test report explains which ones matter to this client. That takes three different signals, and PenTest+ questions often test whether you know what each one measures.'
    ],
    table: {
      head: ['Signal', 'What it tells you', 'What it does not tell you'],
      rows: [
        ['CVSS base score', 'How severe the flaw is if exploited, on a 0–10 scale', 'Whether anyone is exploiting it'],
        ['EPSS', 'Estimated probability of exploitation in the wild in the next 30 days', 'How much damage it would do to this client'],
        ['CISA KEV catalog', 'Exploitation has been confirmed', 'That anything missing from the list is safe'],
        ['Your own test result', 'Whether it works here, with these controls', 'How widely it is exploited elsewhere']
      ]
    },
    extra: 'Include the vector and the CVSS version with every score. A 9.8 under v3.1 and a score under v4.0 come from different metrics and scoring methods and should not be compared directly.',
    example: 'Finding A is AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H, a 9.8, on a host that only two administrators can reach. Finding B is reflected cross-site scripting, AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N, a 6.1, on the public login page, and your test used it to capture a working session. Report both, but B may be the more urgent story because you showed it leads to account takeover. Explain that reasoning in the report and leave the base score unchanged.',
    tips: [
      'If one option is confirmed as exploited and exposed to the internet, it usually outranks a higher score on an isolated system.',
      'Do not raise a base score to express urgency. Use the priority or risk rating in the report instead.',
      'A chain of two medium findings can have a high combined impact. Describe the chain as its own finding.'
    ],
    links: [{ href: 'risk-based-prioritization-using-exploitability.html', label: 'Risk-based prioritisation' }, { href: '../cysa/cvss-scoring.html', label: 'How to read each CVSS metric (CySA+)' }, { href: '../tools/cvss-calculator.html', label: 'Free CVSS v3.1 calculator' }]
  },

  'cism/quantum-computing': {
    title: 'The quantum risk a security manager has to plan for',
    intro: [
      'A large enough quantum computer would break the public-key algorithms that protect most key exchange and digital signatures today. No such machine is publicly known, so the management question is about timing: how long must the data stay secret, and how long will migration take?'
    ],
    table: {
      head: ['In use today', 'Effect of a large quantum computer', 'Planned response'],
      rows: [
        ['RSA, Diffie-Hellman and elliptic curve', 'Broken by Shor’s algorithm', 'Replace with post-quantum algorithms'],
        ['AES', 'Grover’s algorithm roughly halves the effective key strength; AES is not broken', 'Prefer 256-bit keys for data that must stay secret for decades'],
        ['SHA-2 and SHA-3', 'Weakened, not broken', 'Use longer outputs where needed']
      ]
    },
    extra: 'NIST published its first post-quantum standards in August 2024: FIPS 203 (ML-KEM) for key establishment, and FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA) for signatures.',
    example: 'A hospital group must keep research records confidential for 25 years. An attacker can record encrypted traffic now and decrypt it later. If migration takes five years and a capable machine appears in 15, data sent today is already at risk, because it must stay secret for 25 years and the machine arrives in 15. The migration is also late: 5 + 25 is more than 15, so even data sent on the last day before migration ends would be exposed. A session token that expires in ten minutes carries no such risk. The first action is an inventory of where public-key cryptography protects long-lived data.',
    tips: [
      'Look for data with a long confidentiality life. That is where “harvest now, decrypt later” matters.',
      'Inventory and risk assessment come before buying a product.',
      'Crypto-agility, the ability to change algorithms without rebuilding systems, is a programme goal and belongs in supplier requirements too.'
    ],
    links: [{ href: 'risk-treatment-options.html', label: 'Risk treatment options' }, { href: 'risk-assessment-methodologies.html', label: 'Risk assessment methodologies' }]
  },

  'cysa/threat-hunting': {
    title: 'How to turn a suspicion into a threat hunt',
    intro: [
      'Threat hunting starts where alerts stop. The hunter assumes something has been missed, states what it would look like and searches for it. The quality of a hunt depends on the hypothesis: it should name a behaviour, a place to look and the evidence that would prove it wrong.'
    ],
    table: {
      head: ['Suspected behaviour', 'Where to look', 'What stands out'],
      rows: [
        ['Persistence through scheduled tasks', 'Event ID 4698, Sysmon process creation (ID 1)', 'Tasks that start encoded PowerShell'],
        ['Service-based lateral movement', 'Event ID 7045 with a type 3 logon (4624)', 'A new service right after a remote logon'],
        ['Remote execution through WMI', 'Process creation logs', 'WmiPrvSE.exe starting a command shell'],
        ['Command-and-control beaconing', 'Proxy, DNS and network connection logs', 'Regular intervals to a rare domain'],
        ['Credential dumping', 'Sysmon process access (ID 10)', 'An unusual process reading LSASS memory']
      ]
    },
    example: 'Hypothesis: “If someone is using WMI to move between our servers, WmiPrvSE.exe will have started cmd.exe or powershell.exe on at least one of them in the last 30 days.” The search returns 40 hits. Thirty-eight match the inventory tool’s service account and schedule. Two come from a user workstation at night. Those two go to incident response, and the query becomes a detection rule with the inventory tool excluded.',
    tips: [
      'In ATT&CK, a tactic is the goal and a technique is the method.',
      'A good hypothesis can be tested with data you collect. If the logs do not exist, the first result of the hunt is a logging gap.',
      'A hunt that finds nothing still has value if it produces a new detection or confirms coverage.'
    ],
    links: [{ href: 'log-sources-and-log-ingestion.html', label: 'Log sources and ingestion' }, { href: '../securityx/threat-hunting-and-threat-intelligence.html', label: 'Sharing intelligence with STIX and TAXII (SecurityX)' }]
  },

  'cysa/attack-identification-and-root-cause-analysis': {
    title: 'From the alert to the root cause',
    intro: [
      'An alert shows a symptom. Root cause analysis works backwards from it until you reach the condition that let the attacker in. Scoping then works forwards until you know how far they got. Fixing only the symptom invites the same attacker back through the same door.'
    ],
    table: {
      head: ['Evidence', 'What it suggests', 'Next question'],
      rows: [
        ['Web server process starts a command shell', 'Web shell or code execution in the application', 'Which upload or request came just before?'],
        ['Zone.Identifier stream on a file', 'The file came from another zone, usually the internet (ZoneId 3)', 'Which site or email delivered it?'],
        ['Many failures, then one success', 'A guessed or sprayed password', 'Why was one factor enough?'],
        ['Office application starts a script host', 'Malicious document', 'Who else received it?'],
        ['Same file hash on several hosts', 'Spread, or a shared source', 'Which host had it first?']
      ]
    },
    example: 'A server runs an unknown binary. The process tree shows that the web server started it. The access log shows a file upload two minutes earlier, and the upload form accepts any file type. The binary is the symptom, the upload is the entry point, and the missing file validation is the root cause. Removing the binary contains nothing if the form stays open, and the analyst still has to check whether the server’s stored credentials were used elsewhere.',
    tips: [
      'Build a timeline in a single time zone before naming a cause.',
      'To find the scope, search all telemetry for the domain, address and hash. Do not stop at the first host.',
      'Root cause is something you can fix: a missing control, a misconfiguration or a process gap. “Malware” is not a root cause.'
    ],
    links: [{ href: 'containment-strategies.html', label: 'Containment strategies' }, { href: 'digital-forensics.html', label: 'Digital forensics' }]
  },

  'issap/privileged-access-management-and-just-in-time-access': {
    title: 'Designing privileged access that does not stand open',
    intro: [
      'Permanent administrator rights are an exposure every hour they exist, even when nobody uses them. An ISSAP design reduces that exposure in layers: know which privileged accounts exist, protect their credentials, then remove standing rights wherever work allows it.'
    ],
    table: {
      head: ['Component', 'Purpose', 'Design question'],
      rows: [
        ['Discovery', 'Finds administrator, service, application and shared accounts', 'How are new accounts detected after the first scan?'],
        ['Credential vault', 'Stores and rotates secrets', 'What happens if the vault is unavailable?'],
        ['Session broker', 'Connects the administrator without revealing the password, and records the session', 'Can anyone go around it?'],
        ['Just-in-time elevation', 'Grants rights for a limited time after approval', 'Who approves at 3 a.m.?'],
        ['Break-glass account', 'Access when the normal path fails', 'How is use detected and reviewed?']
      ]
    },
    extra: 'Just-in-time limits how long a right exists. Just-enough administration limits what the right allows. A strong design uses both.',
    example: 'Six engineers hold permanent domain administrator rights that they use about four hours a month. In the new design their daily accounts have no privileges. An approved request grants a role for two hours, through a broker that records the session, from a hardened workstation. Two break-glass accounts stay outside the broker, with sealed credentials and an alert on any use. Standing privilege for the six drops from about 730 hours a month each to none. What remains is the two-hour windows they request.',
    tips: [
      'If the organisation does not know which privileged accounts exist, discovery comes first.',
      'Service accounts need rotation and scope limits too. They cannot answer an MFA prompt.',
      'A vault that administrators can bypass is storage, not control. Look for the design that closes the direct path.'
    ],
    links: [{ href: 'identity-governance-and-administration.html', label: 'Identity governance and administration' }, { href: 'session-management-and-token-security.html', label: 'Session management and token security' }]
  },

  'issap/server': {
    label: 'Server and virtualisation security',
    title: 'Choosing the right isolation for a server workload',
    intro: [
      'Server questions in ISSAP are design questions. How strongly must workloads be separated, how do you know a host is still in its approved state, and who can change it? The strength of the separation should follow the sensitivity of what runs side by side.'
    ],
    table: {
      head: ['Option', 'What tenants share', 'When it fits'],
      rows: [
        ['Separate physical hosts', 'Network and facilities only', 'Highest sensitivity, or a regulatory demand'],
        ['Virtual machines on a Type 1 hypervisor', 'Hypervisor and hardware', 'Different trust levels with a managed host'],
        ['Virtual machines on a Type 2 hypervisor', 'Hypervisor, host operating system and hardware', 'Desktops and labs'],
        ['Containers', 'Operating system kernel', 'Workloads at the same trust level']
      ]
    },
    extra: 'A hardened baseline, such as one adapted from a CIS Benchmark, sets the approved state. Secure Boot checks signatures before code runs at start-up. Measured Boot records what ran, in a TPM, so that another system can verify it later.',
    example: 'A provider runs a payroll service and a public demo site. Containers on one host would be cheap, but a kernel flaw reached through the demo would expose payroll. The architect puts them on separate virtual machines in different clusters, keeps the hypervisor management network apart from both, and builds each role from its own baseline. The demo team loses nothing, and payroll no longer depends on the demo being well written.',
    tips: [
      'Define the baseline before automating the build. Automation repeats mistakes as reliably as good settings.',
      'Containers share a kernel. If tenants must not trust each other, look for a stronger boundary.',
      'Access to the hypervisor’s management interface equals access to every guest. Treat it as privileged.'
    ],
    links: [{ href: 'cloud-infrastructure-security.html', label: 'Cloud infrastructure security' }, { href: 'network-segmentation-and-microsegmentation-design.html', label: 'Segmentation design' }]
  },

  'securityx/authentication-and-authorization-models': {
    title: 'Matching the access model and the sign-in method to the case',
    intro: [
      'Authentication proves who is asking. Authorisation decides what they may do. SecurityX scenarios usually fail in one of the two, so decide which one is broken before you look at the options.'
    ],
    table: {
      head: ['Model', 'Access is decided by', 'Clue in the scenario'],
      rows: [
        ['RBAC', 'The person’s role', 'Stable job functions, easy review'],
        ['ABAC', 'Attributes of user, resource, action and context', 'Department and device and location together'],
        ['MAC', 'Labels and clearances set centrally', 'Classified data; owners cannot change access'],
        ['DAC', 'The resource owner', 'Users share their own files'],
        ['Rule-based', 'Conditions an administrator sets, whoever the user is', 'Firewall rules, time-of-day limits']
      ]
    },
    extra: 'Sign-in methods differ in how they resist phishing. A one-time code or a push prompt can be relayed or approved by mistake. A FIDO2/WebAuthn credential is tied to the genuine site’s origin, so a look-alike site gets nothing it can use. Number matching makes push fatigue harder to exploit, but it does not make push phishing-resistant.',
    example: 'A nurse should open a record only for patients on the current ward, from a hospital device. With roles alone, you would need a role for each ward and device type, and it would change every shift. With attributes, one policy covers it: role is nurse, patient’s ward equals nurse’s ward, device is managed. The role still matters, as one attribute among several.',
    tips: [
      'When several conditions must hold together, ABAC is usually the answer.',
      'If the attacker already had the correct password, the fix is in the second factor or the session, not in password length.',
      'OAuth 2.0 delegates authorisation. OpenID Connect adds the identity layer.'
    ],
    links: [{ href: 'identity-and-access-management-architecture.html', label: 'Identity and access management architecture' }, { href: 'identity-engineering-and-implementation.html', label: 'Fixing SAML, OIDC and secrets problems' }]
  },

  'secplus/technical-change-management-implications': {
    title: 'What a technical change can break, and how to check first',
    intro: [
      'Security+ treats change management as a security control, because many outages and exposures begin with an approved change nobody tested. The technical side asks what the change touches: lists that allow or block software, running services, old applications and anything that depends on them.'
    ],
    table: {
      head: ['Implication', 'What can go wrong', 'Check before the change'],
      rows: [
        ['Allow list', 'A legitimate program is blocked', 'Run in audit mode and review what would be blocked'],
        ['Deny list', 'A new or altered threat is not on the list', 'Do not rely on it alone'],
        ['Service or application restart', 'Users lose sessions or unsaved work', 'Use a maintenance window and tell users'],
        ['Legacy application', 'It fails with the new setting and has no vendor support', 'Test it separately and plan an exception'],
        ['Dependencies', 'Another system stops when this one changes', 'Map what connects to it']
      ]
    },
    extra: 'Finish the change by updating diagrams, procedures and the version record. Out-of-date documents turn the next incident into guesswork.',
    example: 'A team disables an old TLS version on a web server. The site works, but a warehouse scanner that uses the old version stops sending stock updates. A dependency check would have found it. So would a pilot on one server. The backout plan, restoring the previous configuration file from version control, brings the scanners back in minutes while a supported client is arranged.',
    tips: [
      'An allow list blocks everything that is not approved. A deny list permits everything that is not known to be bad.',
      'For “what should be done FIRST” with a risky rollout, look for testing or audit mode before enforcement.',
      'A backout plan is written before the change, not during the outage.'
    ],
    links: [{ href: 'change-management-business-processes.html', label: 'Change management business processes' }, { href: 'secure-baselines-and-hardening-of-endpoints.html', label: 'Secure baselines and hardening' }]
  },

  'secplus/indicators-of-malicious-activity': {
    title: 'Reading indicators: what each sign points to',
    intro: [
      'An indicator is a clue that something may be wrong. One clue rarely proves an attack, so Security+ questions give you a short log or a description and ask for the most likely explanation. Read the pattern first: how many accounts, how many sources, over how much time.'
    ],
    table: {
      head: ['Indicator', 'Often points to', 'An innocent explanation to rule out'],
      rows: [
        ['Account lockouts across many users', 'Password guessing against many accounts (careful spraying stays under the lockout limit)', 'A password change that left old passwords saved on devices'],
        ['Impossible travel', 'Stolen credentials', 'A VPN or mobile gateway in another country'],
        ['Concurrent sessions', 'A shared or stolen account', 'A phone and a laptop in use together'],
        ['High processor or network use', 'Cryptomining, a botnet or data theft', 'A backup or update'],
        ['Missing logs or an odd logging time', 'An attacker hiding activity', 'A failed log agent or a wrong clock'],
        ['Files that cannot be opened', 'Ransomware', 'A storage or permission fault']
      ]
    },
    example: 'At 02:10 one workstation starts sending 400 MB an hour to an address it has never contacted. The backup runs at 23:00 to a known server, so that does not explain it. The same user also signed in at 02:05 from a new location. Two separate indicators now agree, which makes data theft through a stolen account far more likely than a fault. The next step is to contain the host and the account, and keep the logs.',
    tips: [
      'Many accounts with one or two failures each suggests spraying. One account with many failures suggests brute force.',
      'Missing logs are an indicator in their own right.',
      'Choose the option that explains every detail in the log. Discard one that explains only the first line.'
    ],
    links: [{ href: 'password-attacks.html', label: 'Password attacks' }, { href: 'security-monitoring-and-alerting.html', label: 'Security monitoring and alerting' }]
  },

  'secplus/password-attacks': {
    title: 'How to tell password attacks apart in a log',
    intro: [
      'Security+ password questions usually show you a pattern and ask for its name or the best defence. Three counts settle most of them: how many accounts, how many passwords per account, and whether the attacker already had valid pairs.'
    ],
    table: {
      head: ['Attack', 'Pattern', 'Best-fitting defence'],
      rows: [
        ['Brute force', 'One account, many passwords', 'Lockout or throttling, long passwords'],
        ['Password spraying', 'Many accounts, one or two common passwords each', 'Banned-password list, MFA, alerts across accounts'],
        ['Credential stuffing', 'Many accounts, one specific pair each, a small success rate', 'MFA, checks against breached passwords'],
        ['Dictionary', 'Likely words and variations', 'Longer passphrases, banned-password list'],
        ['Rainbow table', 'Offline, using precomputed hashes', 'A unique salt for each password']
      ]
    },
    extra: 'Spraying slips under a lockout rule because each account sees only one or two failures. You notice it by counting failures across all accounts, for example by source address.',
    example: 'A log shows 500 accounts with one failed sign-in each within half an hour, then three successes. Lockout never triggered. That is spraying, and the three successes need a password reset and a session review now. Had the log shown 500 different email and password pairs with a one per cent success rate, it would be credential stuffing, and the company’s own password database might be perfectly intact.',
    tips: [
      'Salting defeats precomputed tables. It does not stop someone guessing a weak password.',
      'Lockout helps against brute force and does little against spraying.',
      'MFA is the most useful single control when the attacker already holds a correct password.'
    ],
    links: [{ href: 'indicators-of-malicious-activity.html', label: 'Indicators of malicious activity' }, { href: '../pentest/password-attacks.html', label: 'Which attack a tester would choose, and why (PenTest+)' }]
  },

  'secplus/wireless-security': {
    title: 'Choosing Wi-Fi security settings for a scenario',
    intro: [
      'Two decisions answer most Security+ wireless questions. First, which WPA mode: a shared password for a home or small office, or individual sign-in for a company. Second, if it is a company, which EAP method carries the sign-in.'
    ],
    table: {
      head: ['Option', 'How it authenticates', 'When to choose it'],
      rows: [
        ['WPA2-Personal', 'Pre-shared key; a captured handshake can be attacked offline', 'Only when devices cannot use WPA3'],
        ['WPA3-Personal', 'SAE, which resists offline guessing', 'A shared password is acceptable'],
        ['Enterprise with EAP-TLS', 'Certificates on both client and server', 'Strongest choice; needs certificates on devices'],
        ['Enterprise with PEAP', 'Server certificate, then a password inside the tunnel', 'No client certificates'],
        ['Enterprise with EAP-TTLS', 'Server certificate, with a choice of inner methods', 'Mixed clients']
      ]
    },
    extra: 'In an 802.1X network the device is the supplicant, the access point is the authenticator and the RADIUS server is the authentication server. WPA3 also requires protected management frames, which block the forged deauthentication messages used to force a new handshake.',
    example: 'A clinic uses WPA2-Personal and the password is known to former staff. Changing the password helps for a week. Moving to WPA3-Personal stops offline guessing but still gives everyone the same secret. With Enterprise mode and EAP-TLS, each device has its own certificate, and a lost tablet is dealt with by revoking one certificate. Patients get a separate guest network with no route to clinical systems.',
    tips: [
      'If the question says no passwords, or certificates on both sides, choose EAP-TLS.',
      'A site survey comes before buying or placing access points. A heat map shows the result.',
      'Hiding the SSID and filtering MAC addresses are not security controls you can depend on.'
    ],
    links: [{ href: 'access-control-models-and-mfa.html', label: 'Access control models and MFA' }, { href: 'firewall-rules.html', label: 'Firewall rules' }]
  },

  'issap/operational-technology': {
    title: 'Why OT architecture puts safety before confidentiality',
    intro: [
      'Operational technology controls physical processes: pumps, turbines, production lines. A wrong command can injure someone, and a restart can stop a plant. That changes the order of priorities. Safety and availability come first, and familiar IT actions such as scanning, patching or isolating a host need agreement with operations.'
    ],
    table: {
      head: ['Design element', 'What it does', 'Point to remember'],
      rows: [
        ['Purdue levels', 'Separate field devices and control (0–2), site operations (3) and business systems (4–5)', 'Traffic should not jump straight from business to control'],
        ['Industrial DMZ', 'Holds shared services between levels 3 and 4', 'Sessions end there; nothing passes straight through'],
        ['Zones (ISA/IEC 62443)', 'Group assets with the same security requirements', 'Each zone has a target security level'],
        ['Conduits (ISA/IEC 62443)', 'Group the communications that connect zones', 'Controls are applied to the conduit'],
        ['Unidirectional gateway', 'Lets data leave in hardware, with no return path', 'Suits monitoring; no remote control through it']
      ]
    },
    example: 'A bottling plant wants production figures in a cloud dashboard. Connecting the cloud service to the controllers would be quick and would open a path back to them. Instead, the historian at level 3 copies its data to a replica in the industrial DMZ, and the dashboard reads the replica. If the dashboard is compromised, the attacker reaches a copy. Where even that is too much risk, a unidirectional gateway replaces the firewall on the outbound path.',
    tips: [
      'With a live process, assess the safety effect with operations before isolating anything.',
      'If a controller cannot be patched, look for compensating controls: segmentation, allow-listing and passive monitoring.',
      'Active scanning can crash older devices. Passive discovery is the safer first step.'
    ],
    links: [{ href: 'network-segmentation-and-microsegmentation-design.html', label: 'Segmentation design' }, { href: 'secure-remote-access.html', label: 'Secure remote access' }]
  },

  'ccsp/software-composition-analysis-and-supply-chain-security': {
    title: 'Knowing what is inside the software you run in the cloud',
    intro: [
      'Most cloud applications contain more third-party code than code written in-house. Software composition analysis (SCA) lists those components and checks them against known vulnerabilities and licences. Supply chain security asks a wider question: can you trust how the component was built and delivered?'
    ],
    table: {
      head: ['Control', 'Question it answers', 'Where it stops'],
      rows: [
        ['SCA', 'Do our components have known flaws or licence issues?', 'Cannot find new flaws in your own code'],
        ['SAST', 'Does our own source code contain weaknesses?', 'Says little about third-party packages'],
        ['SBOM (SPDX or CycloneDX)', 'What is in this release?', 'A list, not a risk decision'],
        ['VEX', 'Does this known flaw affect this product?', 'Depends on the supplier’s analysis'],
        ['Signing and provenance (for example SLSA)', 'Who built this, from which source, and was it changed?', 'Signed code can still be vulnerable']
      ]
    },
    extra: 'Two package attacks are easy to confuse. Typosquatting relies on a misspelled name. Dependency confusion publishes a public package with the same name as your private one, hoping the build tool picks the public copy.',
    example: 'A critical flaw is announced in a logging library. Team A searches its SBOM store and knows in minutes that 4 of 60 services include the affected version. Team B starts asking developers. Team A then checks which of the four actually call the vulnerable function, patches the exposed one first and blocks the bad version in the build pipeline. The SBOM did not fix anything, but it turned a week of searching into a short list.',
    tips: [
      'A finding in a transitive dependency still needs a decision. Check whether the code path can be reached, then patch, replace or apply a compensating control.',
      'Pin versions and verify hashes, so that the build uses what you tested.',
      'The cloud provider secures its platform. The packages you deploy on it are your responsibility.'
    ],
    links: [{ href: 'devsecops-and-ci-cd-pipeline-security.html', label: 'CI/CD pipeline security' }, { href: 'application-security-testing.html', label: 'Application security testing' }]
  },

  'securityx/attack-techniques-and-detection': {
    title: 'Windows attack techniques and the events that expose them',
    intro: [
      'SecurityX expects you to go from raw events to a named technique and then to a fix. For Windows domains, the event ID tells you what happened, and the detail beside it, such as the logon type, the encryption type or the service name, tells you why it matters.'
    ],
    table: {
      head: ['Technique', 'Telltale evidence', 'Durable fix'],
      rows: [
        ['Pass the hash', '4624 logon type 3 using NTLM from an unexpected host', 'Unique local administrator passwords (LAPS), less NTLM'],
        ['PsExec-style movement', '7045 new service shortly after a type 3 logon', 'Restrict administrator shares and remote service creation'],
        ['Kerberoasting', 'Many 4769 requests from one user, often with RC4 (0x17)', 'Group managed service accounts, AES only'],
        ['Golden Ticket', '4769 activity without a matching 4768', 'Reset the KRBTGT password twice'],
        ['Silver Ticket', 'Service access with no 4769 on the domain controller', 'Rotate the service account’s key'],
        ['DCSync', '4662 replication rights used by an account that is not a domain controller', 'Remove replication rights from ordinary accounts']
      ]
    },
    example: 'At 14:02 one user account requests tickets for 35 services in 20 seconds, all with encryption type 0x17. Nobody uses 35 services in 20 seconds. The requests are legitimate Kerberos traffic, so blocking them would break sign-in. The attacker wants to crack the service passwords offline. Disabling the user removes the symptom. Moving the services to managed accounts with new long random passwords retires the old passwords and makes later tickets impractical to crack. The old passwords may still be cracked from the tickets already taken, so check they are not reused anywhere.',
    tips: [
      'A Golden Ticket forges the ticket-granting ticket with the KRBTGT key. A Silver Ticket forges one service’s ticket with that service’s key.',
      'KRBTGT is reset twice because the domain keeps the previous password valid. Leave time between the two resets for replication and for existing tickets to expire.',
      'Prefer fixes that remove the weakness over answers that block one address or one user.'
    ],
    links: [{ href: 'log-analysis-and-artifact-interpretation.html', label: 'Log analysis and artifact interpretation' }, { href: 'security-orchestration-and-detection-engineering.html', label: 'Detection engineering' }]
  },

  'securityx/malware-and-attack-analysis': {
    title: 'Picking the next step when you analyse a sample',
    intro: [
      'Malware questions in SecurityX rarely ask for a family name. They give you partial results and ask what to do next, or what a set of API calls means. Work from the cheapest and safest step to the most expensive: triage, behaviour, then code.'
    ],
    table: {
      head: ['What you see', 'What it suggests', 'Sensible next step'],
      rows: [
        ['UPX sections, high entropy, few strings', 'The file is packed', 'Unpack it, then repeat static analysis'],
        ['Checks of processor count, memory or mouse movement, then exit', 'Sandbox evasion', 'Use a realistic, instrumented environment'],
        ['Long sleep calls', 'Waiting out the sandbox', 'Extend or accelerate time'],
        ['CREATE_SUSPENDED, unmap, write memory, resume thread', 'Process hollowing', 'Dump the process memory'],
        ['A signed program loads an unsigned library from its own folder', 'DLL side-loading', 'Compare the library’s path and signature']
      ]
    },
    extra: 'Packing alone is not proof of malice, because some legitimate software is packed. Treat it as a reason to look deeper.',
    example: 'A sample does nothing for three minutes in a sandbox with one processor and no user activity. An analyst could report it as harmless. The trace shows that it read the processor count and the cursor position and then exited, so it made a decision. Run again with four processors, realistic files and simulated mouse movement, it contacts a server. That address, the mutex name and the dropped file’s hash become indicators for the rest of the estate.',
    tips: [
      'A clean sandbox result means “not observed”, not “safe”.',
      'Read API sequences as a story. The order shows the technique.',
      'Collect volatile evidence such as memory before you shut down an infected host.'
    ],
    links: [{ href: 'digital-forensics-and-evidence-handling.html', label: 'Digital forensics and evidence handling' }, { href: 'attack-techniques-and-detection.html', label: 'Windows attack techniques and their events' }]
  },

  'securityx/network-security-engineering': {
    title: 'Placing network controls where they can act',
    intro: [
      'Network engineering questions are about fit. Each control sees one layer of traffic and can act at one point. Start with what must be stopped, then find the control that can see it, and check that it is in a mode that acts.'
    ],
    table: {
      head: ['Problem', 'Control that fits', 'Common wrong turn'],
      rows: [
        ['Clients look up malicious domains', 'Protective DNS or a sinkhole', 'DNSSEC, which proves a record is genuine but blocks nothing'],
        ['Data hidden in DNS queries', 'Query inspection, limits and forced use of internal resolvers', 'Blocking one domain at a time'],
        ['SQL injection against a web application', 'WAF in blocking mode, plus a fix in the code', 'A network firewall rule on port 443'],
        ['Attackers move between servers', 'Microsegmentation', 'A stronger perimeter'],
        ['Unknown devices plugged in', '802.1X network access control', 'MAC filtering'],
        ['Stolen route to your addresses', 'RPKI route origin validation', 'TLS alone']
      ]
    },
    extra: 'Encrypted DNS hides lookups from your own monitoring too. DNS over TLS uses port 853 and is easy to spot. DNS over HTTPS blends in with web traffic on port 443, so managed devices should be configured to use an approved resolver.',
    example: 'One host sends 300 TXT queries an hour to random-looking names under a single domain. The firewall allows DNS, so it sees nothing unusual. The length and randomness of the names suggest tunnelling. The engineer isolates the host, blocks direct DNS to the internet for all clients, and adds a detection on query volume and name length at the internal resolver. The next tunnel through a new domain is caught by the pattern.',
    tips: [
      'Check the mode. A WAF or IPS in detection mode logs an attack and lets it through.',
      'Tune before you block. Switching untuned rules to blocking causes the outage you wanted to prevent.',
      'DNSSEC gives authenticity and integrity. It does not give confidentiality.'
    ],
    links: [{ href: 'wireless-and-remote-access-security.html', label: 'Wireless and remote access security' }, { href: 'cloud-and-container-security-engineering.html', label: 'Cloud and container security engineering' }]
  },

  'securityx/threat-hunting-and-threat-intelligence': {
    title: 'Sharing threat intelligence and making it useful',
    intro: [
      'Threat intelligence has value when it changes what you detect or decide. SecurityX tests the plumbing that moves it between organisations, the rules for sharing it, and the judgement about which intelligence lasts.'
    ],
    table: {
      head: ['Term', 'What it is', 'Easy to confuse with'],
      rows: [
        ['STIX 2.1', 'A JSON format that describes threats and how they relate', 'TAXII'],
        ['TAXII 2.1', 'An HTTPS-based protocol for exchanging that content', 'STIX'],
        ['TAXII collection', 'A set of objects that a client requests from a server', 'A channel, which is a publish and subscribe model'],
        ['Traffic Light Protocol', 'Labels that say how far information may be shared', 'A severity rating'],
        ['Pyramid of Pain', 'How hard it is for an attacker to change each kind of indicator', 'A kill chain']
      ]
    },
    extra: 'TLP 2.0 has four main labels: RED for named recipients only, AMBER for the recipient’s organisation and its clients on a need-to-know basis, GREEN for the community and CLEAR for anyone. AMBER+STRICT limits sharing to the organisation itself.',
    example: 'A partner shares a report marked TLP:AMBER with 200 IP addresses and a note that the group disables backups before encrypting. The addresses will be stale within days, so they go into an automated block list with an expiry date. The behaviour goes into a detection rule that will still work after the group changes servers. The report can be shared with clients who need it to protect themselves, but it cannot be posted on a public forum.',
    tips: [
      'STIX is the content and TAXII is the transport.',
      'Hashes are trivial for an attacker to change. Tactics, techniques and procedures are the hardest.',
      'Intelligence without an expiry date or a source rating turns into false positives.'
    ],
    links: [{ href: 'security-monitoring-and-siem-engineering.html', label: 'Monitoring and SIEM engineering' }, { href: '../cysa/threat-hunting.html', label: 'Writing and testing a hunt hypothesis (CySA+)' }]
  },

  'csslp/risk-concepts': {
    title: 'Risk vocabulary for software, with one worked calculation',
    intro: [
      'CSSLP risk questions often hinge on a single word. A threat is something that could cause harm. A vulnerability is the weakness it could use. Risk combines how likely that is with how bad it would be. Confusing these terms leads to the wrong control.'
    ],
    table: {
      head: ['Term', 'In a software project', 'Who decides or acts'],
      rows: [
        ['Asset', 'Customer records in the order system', 'Business owner sets the value'],
        ['Threat', 'A criminal testing stolen passwords', 'Security team describes it'],
        ['Vulnerability', 'A login form with no limit on attempts', 'Development team fixes it'],
        ['Residual risk', 'What remains after throttling and MFA', 'Business owner accepts it or asks for more'],
        ['Compensating control', 'A rule at the gateway until the fix ships', 'Operations, for a limited time']
      ]
    },
    extra: 'For a quantitative estimate, single loss expectancy (SLE) is asset value times exposure factor. Annualised loss expectancy (ALE) is SLE times the annual rate of occurrence.',
    example: 'An order system is worth €400,000 to the business, and an outage caused by a known flaw would cost 25% of that. SLE is €100,000. If it is expected once every five years, the annual rate is 0.2 and ALE is €20,000. A fix costing €8,000 a year that removes most of the risk is easy to defend. One costing €50,000 a year is not, unless something the formula leaves out, such as patient safety or a legal duty, decides the matter.',
    tips: [
      'Developers and security staff recommend. The accountable business owner accepts the risk, in writing.',
      'If people could be harmed while a fix is built, interim protection comes before the perfect solution.',
      'Transferring risk to an insurer or supplier moves some cost. It does not move accountability.'
    ],
    links: [{ href: 'threat-modeling-methodologies.html', label: 'Threat modelling methods' }, { href: 'defense-in-depth-and-layered-controls.html', label: 'Defence in depth' }]
  },

  'securityx/identity-engineering-and-implementation': {
    title: 'Troubleshooting federation, tokens and secrets',
    intro: [
      'These SecurityX questions put you in front of a broken integration or a leaked secret. The error message usually contains the answer, if you know which protocol does what and which check failed.'
    ],
    table: {
      head: ['Protocol', 'Job', 'Typical failure'],
      rows: [
        ['SAML 2.0', 'Browser single sign-on with signed XML assertions', 'Clock skew, wrong audience, expired signing certificate'],
        ['OAuth 2.0', 'Delegated access to APIs', 'Access token used as proof of identity'],
        ['OpenID Connect', 'Identity layer on OAuth 2.0, with an ID token', 'Issuer, audience or nonce not validated'],
        ['SCIM', 'Creates, updates and removes accounts', 'Leavers stay active because removal is not connected'],
        ['Kerberos', 'Tickets inside a domain', 'Clock skew or a wrong service principal name']
      ]
    },
    extra: 'Mobile and single-page apps cannot keep a client secret. They should use the authorisation code flow with PKCE, which ties the code to the app that requested it.',
    example: 'Users sign in at the identity provider but the application rejects them with “NotOnOrAfter” two minutes in the past. The password is fine, and nothing points to the signature or the user mapping, because the check that failed is about time. One server’s clock is wrong. Pointing both at the same time source fixes it. Extending the assertion’s lifetime to an hour would also make the error go away, and would give a stolen assertion an hour of use.',
    tips: [
      'A leaked key is rotated or revoked first. Deleting it from the repository leaves it in the history, and possibly in someone’s copy.',
      'Prefer short-lived credentials issued at run time over keys stored in files.',
      'Single sign-on and provisioning are separate. Disabling sign-in does not always end sessions or API keys in the application.'
    ],
    links: [{ href: 'authentication-and-authorization-models.html', label: 'Access models and phishing-resistant sign-in' }, { href: 'cryptographic-implementation.html', label: 'Cryptographic implementation' }]
  },

  // Pages that ranked near the top 10 before impressions fell (Search Console, 24 December 2026).
  'cc/cia-triad': {
    title: 'How to tell which part of the CIA triad is affected',
    intro: [
      'Most CIA triad questions describe an event and ask which goal it broke. Start with what happened to the data or the system, not with who did it or how. If someone saw data they should not have seen, confidentiality failed. If data or a system was changed without approval, integrity failed. If people who needed it could not use it, availability failed.'
    ],
    table: {
      head: ['Goal', 'Typical failures', 'Controls that support it'],
      rows: [
        ['Confidentiality', 'Stolen laptop, misdirected email, shoulder surfing', 'Encryption, access control, data classification'],
        ['Integrity', 'Altered records, a corrupted file, a tampered download', 'Hashing, digital signatures, change control'],
        ['Availability', 'Power loss, denial of service, failed disk', 'Redundancy, backups, spare capacity']
      ]
    },
    extra: 'One event can break more than one goal. Ransomware that encrypts files stops people using them, so availability is the usual answer. If the attackers also copied the files first, confidentiality is lost too. The three goals can also pull against each other: every extra approval step protects confidentiality or integrity but can slow down people who need the data quickly.',
    example: 'A college publishes exam results on a web portal. On Monday the site is down for three hours, so students cannot see their results: availability. On Tuesday a fault shows some students another person’s results: confidentiality. On Wednesday staff find that a grade was changed from 58 to 85 with no approval on record: integrity. It is the same system and the same data, but each day needs a different control: a second server, a fix to the access check, and an approval step with an audit log.',
    tips: [
      'Encryption mainly protects confidentiality. A plain hash can reveal a change, but it does not hide the data.',
      'Backups restore availability, and they can also bring back a correct copy after data is altered. Read what the question says was lost.',
      'Authentication and non-repudiation are related ideas, but they are not letters in the triad. Here the A stands for availability.'
    ],
    links: [{ href: 'non-repudiation-and-digital-signatures.html', label: 'Non-repudiation and digital signatures' }, { href: 'defense-in-depth-and-layered-security.html', label: 'Defense in depth' }]
  },

  'cgeit/vendor-selection': {
    title: 'What a well-governed vendor selection looks like',
    intro: [
      'CGEIT looks at vendor selection from the governance side. The question is rarely which product is best. It is whether the enterprise decided what it needed, agreed how to judge the offers, involved the right people and can show why it chose the winner. The order of the steps matters, because criteria written after the proposals arrive can be shaped to fit a favourite.'
    ],
    table: {
      head: ['Step', 'What governance expects', 'Warning sign'],
      rows: [
        ['Business case', 'A defined need, an accountable sponsor and a decision to buy rather than build', 'A product was chosen before the need was written down'],
        ['Requirements and criteria', 'Weighted criteria agreed before proposals are opened', 'Weights change after the scores are known'],
        ['Request to the market', 'An RFI to learn what exists, an RFP to compare solutions, an RFQ to compare prices for a known specification', 'An RFQ is sent while the solution is still unclear'],
        ['Due diligence', 'Checks on finances, references, security, compliance and key subcontractors', 'The lowest bidder is accepted without checks'],
        ['Contract', 'Service levels, audit rights, data ownership and exit terms agreed before signing', 'Exit terms are left for later'],
        ['Handover to oversight', 'A named owner who tracks performance, risk and benefits', 'Nobody owns the relationship after signature']
      ]
    },
    extra: 'Outsourcing moves the work, not the accountability. The enterprise still answers to its customers and regulators for the outcome, which is why audit rights and exit terms belong in the selection stage, while there is still room to negotiate.',
    example: 'An insurer weights its criteria before the bids are opened: business fit 40%, risk and compliance 30%, cost 30%. Each is scored out of 10. Vendor A scores 6, 5 and 10, which gives 2.4 + 1.5 + 3.0 = 6.9. Vendor B scores 9, 8 and 6, which gives 3.6 + 2.4 + 1.8 = 7.8. Vendor A is cheaper, but Vendor B is the better match for what the insurer said mattered. Because the weights were approved in advance, the steering committee can defend paying more.',
    tips: [
      'If the scenario has no agreed requirements, defining them comes before contacting vendors, issuing an RFP or discussing price.',
      'When one bid is much cheaper, look for the answer that applies the agreed criteria and assesses the risk, not the one that accepts or rejects it on price alone.',
      'An evaluator with a personal interest in a bidder should declare it and step back from the scoring.'
    ],
    links: [{ href: 'sourcing-strategies.html', label: 'Sourcing strategies' }, { href: 'third-party-and-supplier-oversight-and-performance-monitoring.html', label: 'Supplier oversight and performance' }]
  },

  'cisa/data-classification': {
    title: 'How an IS auditor tests data classification',
    intro: [
      'Data classification sorts information by how much harm its loss, change or exposure would cause, so that protection matches value. CISA questions ask you to think as the auditor. You do not label the data or choose the controls. You check that a scheme exists, that owners have applied it and that the handling people actually do matches the label.'
    ],
    table: {
      head: ['Role', 'Responsible for', 'What the auditor checks'],
      rows: [
        ['Data owner (business)', 'Setting the classification and approving access', 'Owners are named, and their decisions are recorded and reviewed'],
        ['Data custodian (often IT)', 'Applying the storage, backup and access controls the owner requires', 'Settings match the handling rules for that level'],
        ['Data user', 'Following the handling rules', 'Samples of real files, emails and shares'],
        ['IS auditor', 'Independent assurance', 'Findings are based on evidence, and the auditor did not design the scheme']
      ]
    },
    extra: 'An organisation chooses its own levels. A common commercial set is public, internal, confidential and restricted. The number of levels matters less than clear handling rules for each one: who may see it, how it is sent, where it is stored and how it is destroyed.',
    example: 'A policy says confidential files must be encrypted when they leave the company. The auditor picks 25 confidential files sent to outside parties last quarter and finds that 6 went out unencrypted. All 25 were labelled correctly, so in this sample the labels are not the problem. The weakness is in handling. The auditor finds out why it happened, for example because the approved transfer tool rejects large files, and reports the exposure, the cause and a recommendation. Reclassifying the files would not fix anything.',
    tips: [
      'If there is no inventory of information assets or no named owner, that gap usually comes before any question about labels or tools.',
      'The owner decides the classification. Answers that give this decision to IT, the custodian or the auditor are usually traps.',
      'Classification does not set the retention period by itself. Legal, regulatory and business requirements do.'
    ],
    links: [{ href: 'information-security-policies.html', label: 'Information security policies' }, { href: 'identity-and-access-management.html', label: 'Identity and access management' }]
  },

  'ccsp/cloud-computing-characteristics-and-service-capabilities': {
    title: 'Telling the cloud characteristics apart',
    intro: [
      'NIST SP 800-145 lists five essential characteristics of cloud computing. ISO/IEC cloud vocabulary adds a sixth, multitenancy, and CCSP uses both sources. The names are easy to memorise. The hard part is that one scenario can hint at several of them, so look for the detail the question stresses.'
    ],
    table: {
      head: ['Characteristic', 'What it means', 'Often confused with'],
      rows: [
        ['On-demand self-service', 'Customers provision resources without talking to provider staff', 'Rapid elasticity'],
        ['Broad network access', 'Reached over a network by standard methods from many device types', 'Being open to everyone on the internet'],
        ['Resource pooling', 'The provider serves many customers from shared capacity and assigns it as needed', 'Multitenancy'],
        ['Rapid elasticity', 'Capacity grows and shrinks quickly with demand', 'Scalability, which may only mean the ability to grow'],
        ['Measured service', 'Usage is metered, controlled and reported', 'A fixed monthly fee'],
        ['Multitenancy', 'Tenants share resources but are isolated from each other', 'Resource pooling']
      ]
    },
    extra: 'A service capability type describes what the customer gets to use: infrastructure (processing, storage and networks), platform (somewhere to deploy and run code) or application (finished software). As you move from infrastructure to application, the provider runs more of the stack. The customer still answers for its data and for who is given access in all three.',
    example: 'A ticket shop runs 4 servers on a normal day. When a concert goes on sale, the platform adds servers until 40 are running, then removes them an hour later: rapid elasticity. The bill shows the server hours used: measured service. The shop never learns which physical machines it ran on, because they came from capacity shared with other customers: resource pooling. If another customer on the same hardware could read the shop’s orders, that would be a failure of tenant isolation.',
    tips: [
      'Automatic shrinking is the best clue for elasticity. Growth alone may only be scalability.',
      'If the concern is one customer reaching another customer’s data, think about multitenancy and isolation, not pooling.',
      'Private clouds can have these characteristics too. Sharing hardware with other companies is not required for something to be a cloud.'
    ],
    links: [{ href: 'cloud-service-models.html', label: 'Cloud service models' }, { href: 'cloud-deployment-models.html', label: 'Cloud deployment models' }]
  },

  'csslp/secure-coding-standards-and-guidelines': {
    title: 'Which secure coding source does which job?',
    intro: [
      'Several well-known documents are loosely called secure coding standards, but they do different jobs. Some give rules for writing code, some list common weaknesses and some give requirements you can verify. CSSLP questions often turn on using the right one for the task, and on making a standard something the team can check rather than a document nobody opens.'
    ],
    table: {
      head: ['Source', 'What it is', 'Use it to'],
      rows: [
        ['SEI CERT coding standards', 'Rules and recommendations for languages such as C, C++ and Java', 'Set language-specific coding rules'],
        ['MISRA C and C++', 'Guidelines that restrict risky language features', 'Write safety-critical and embedded software'],
        ['OWASP ASVS', 'Verifiable security requirements grouped by level', 'Set and test requirements for a web application'],
        ['OWASP Top 10', 'An awareness list of major web application risks', 'Start training and discussion'],
        ['CWE', 'A catalogue of weakness types with ID numbers', 'Name and track the root cause of a flaw']
      ]
    },
    extra: 'CWE and CVE are easy to swap. A CWE describes a type of weakness, such as CWE-89 for SQL injection. A CVE identifies one specific vulnerability in a specific product.',
    example: 'A team’s standard says “handle input safely”. Reviewers disagree about what that means, and injection flaws keep appearing. The team rewrites it as “database queries must use parameters; building a query by joining strings is not allowed”. A static analysis rule now checks it on each merge request, and exceptions need a recorded reason and an expiry date. The new version works better because a person or a tool can decide whether a piece of code meets it.',
    tips: [
      'Prefer the answer where a rule is specific, taught to developers and enforced in the build over the one that only publishes a document.',
      'Validating input checks what comes in. Encoding output makes data safe for the place it is shown. Cross-site scripting mainly calls for output encoding.',
      'Passing a scan does not prove the code follows the standard. Tools find patterns, while design and business logic flaws still need review.'
    ],
    links: [{ href: 'injection-prevention.html', label: 'Injection prevention' }, { href: 'code-review-and-peer-review-practices.html', label: 'Code review practices' }]
  },

  'cgeit/investment-portfolio-management-and-prioritization': {
    title: 'How to rank IT investments when the budget runs out',
    intro: [
      'Portfolio management asks whether the enterprise is making the right investments as a set. Project management asks whether one piece of work is being delivered well. A project can finish on time and on budget and still be a poor use of money, so CGEIT expects you to judge the whole mix against strategy, value, risk and capacity, and to keep judging it after approval.'
    ],
    table: {
      head: ['Level', 'Main question', 'Typical decision'],
      rows: [
        ['Portfolio', 'Are these the right investments together?', 'Fund, delay, rebalance or stop'],
        ['Programme', 'Will this group of related projects deliver the outcome?', 'Coordinate dependencies and benefits'],
        ['Project', 'Will this output arrive on time, on budget and to the agreed quality?', 'Manage scope, schedule and cost']
      ]
    },
    extra: 'Not every investment competes on return. Work required by law, or needed to keep critical services running, is usually funded first at the lowest cost that meets the need. The rest is then compared using the same criteria. Spreading funds between running, growing and changing the business also stops one urgent area from taking everything.',
    example: 'A company has €1.0 million. A new legal reporting duty costs €0.2 million and must be done, which leaves €0.8 million. Three optional projects remain. A costs €0.8 million and is expected to return €1.2 million, B costs €0.5 million and returns €0.9 million, and C costs €0.3 million and returns €0.6 million. A has the largest single return. B and C together cost the same €0.8 million and return €1.5 million. If strategic fit and risk are similar, funding B and C creates more value, which only shows when the options are compared as a set.',
    tips: [
      'Money already spent is not a reason to continue. Compare the remaining cost with the remaining benefit.',
      'When strategy changes, reviewing the portfolio comes before speeding up the projects already in it.',
      'Business sponsors own the benefits. IT delivers the capability but cannot realise the value alone.'
    ],
    links: [{ href: 'stage-gate-reviews-and-investment-funding-decisions.html', label: 'Stage-gate reviews' }, { href: 'business-case-development-and-cost-benefit-analysis.html', label: 'Business cases and cost-benefit analysis' }]
  },

  'aaia/ai-risk-treatment': {
    title: 'How an auditor judges the treatment of an AI risk',
    intro: [
      'The four treatment options are the same for AI as for any other risk. What changes is how long a decision stays valid. A model’s behaviour can shift when its input data, its users or a supplier’s version changes, so a treatment that was adequate at launch may not be adequate six months later. An auditor therefore checks the decision, the evidence that it works and the trigger for looking again.'
    ],
    table: {
      head: ['Option', 'AI example', 'Evidence to ask for'],
      rows: [
        ['Mitigate', 'Human review of high-impact outputs, tighter input limits, drift monitoring', 'Test results, review records, alerts that were acted on'],
        ['Transfer or share', 'Insurance, or contract terms with a model supplier', 'The signed terms and what they exclude'],
        ['Avoid', 'Not using AI for this decision, or retiring the model', 'Proof that it is really switched off'],
        ['Accept', 'Living with rare errors in a low-impact internal tool', 'Approval by an owner with authority, and a review date']
      ]
    },
    extra: 'Transferring risk moves some of the financial loss. It does not move accountability to customers or regulators, and it does not make the model’s output any better.',
    example: 'A bank uses a model to sort customer complaints. Testing shows it misses 8% of urgent cases, and the approved limit is 2%. The team adds a rule that sends any message mentioning fraud or hardship to a person, and the miss rate falls to 3%. The auditor’s conclusion is not that the control failed or that the risk is closed. Residual risk is lower but still above the limit, so it needs further treatment, or a decision from someone with the authority to approve an exception. The auditor reports the gap and does not accept the risk for management.',
    tips: [
      'Compare residual risk, not the original risk, with the appetite or tolerance.',
      'A human in the loop is only a control if that person has the time, information and authority to overrule the model.',
      'If the model, its data or its purpose has changed since approval, reassessing the risk usually comes before adding controls.'
    ],
    links: [{ href: 'ai-risk-identification-and-assessment-methodologies.html', label: 'Identifying and assessing AI risk' }, { href: 'third-party-and-vendor-ai-risk.html', label: 'Third-party AI risk' }]
  },

  'cc/backup-types-and-restoration-strategies': {
    title: 'Full, incremental or differential: what do you restore?',
    intro: [
      'Backup questions usually test one trade-off. Copying less each night makes backups quicker and smaller, but it can make the restore longer because more sets are needed. To find the answer, ask what each backup is measured against: the last backup of any kind, or the last full one.'
    ],
    table: {
      head: ['Type', 'What it copies', 'What a restore needs'],
      rows: [
        ['Full', 'All selected data', 'The latest full backup'],
        ['Incremental', 'Changes since the last backup of any type', 'The last full, then every incremental after it, in order'],
        ['Differential', 'Changes since the last full backup', 'The last full, then the latest differential']
      ]
    },
    extra: 'Two targets shape the schedule. The recovery point objective (RPO) is how much recent data the business can afford to lose, so it sets how often you back up. The recovery time objective (RTO) is how quickly the service must return, so it affects which type you choose and where the copies are kept. A widely used rule of thumb is 3-2-1: three copies, on two kinds of media, with one kept off site.',
    example: 'A clinic has 500 GB of data and changes a different 10 GB each day. It takes a full backup on Saturday, then a smaller one each night from Sunday. With incrementals, each night copies 10 GB. If the server fails on Friday morning, staff restore the full backup and five incrementals, 550 GB from six sets. With differentials, the nightly copy grows from 10 GB to 50 GB by Thursday, but the restore needs only two sets: the full and Thursday’s differential. The restored data is the same. The clinic is choosing between shorter nights and a simpler recovery.',
    tips: [
      'A backup that has never been restored is unproven. Look for the answer that tests recovery.',
      'Replication and RAID keep a service running, but they copy a deletion or corruption too. They do not replace backups.',
      'To protect against ransomware, look for a copy that attackers cannot change: offline or immutable.'
    ],
    links: [{ href: 'disaster-recovery-strategies-and-site-types.html', label: 'Disaster recovery and site types' }, { href: 'business-impact-analysis.html', label: 'Business impact analysis' }]
  },

  // The pages with most impressions at positions 10 to 20 (Search Console, 2 to 29 December 2026).
  'ccoa/intrusion-detection-and-prevention-systems-and-signature-versus-anomaly-detection': {
    title: 'Signature or anomaly detection, IDS or IPS: what each choice costs',
    intro: [
      'Two separate choices sit behind most questions on this topic. The first is how the sensor decides that traffic is suspicious: by matching known patterns (signatures) or by comparing activity with a learned baseline (anomaly detection). The second is what the sensor does next: an intrusion detection system (IDS) raises an alert, while an intrusion prevention system (IPS) sits in the traffic path and can block. Each choice buys something and costs something, and the scenario usually tells you which cost the organisation cannot afford.'
    ],
    table: {
      head: ['Choice', 'What it gives you', 'What it costs'],
      rows: [
        ['Signature detection', 'Precise alerts for known attacks, with few false positives', 'Misses new or altered attacks until a signature exists, so updates matter'],
        ['Anomaly detection', 'A chance to catch attacks nobody has described yet', 'More false positives, and a baseline that must be relearned when the business changes'],
        ['IDS (out of the traffic path)', 'Visibility with no risk to legitimate traffic', 'The attack reaches its target before anyone responds'],
        ['IPS (inline)', 'Blocking in real time', 'A false positive stops real business, and the sensor becomes a point of failure']
      ]
    },
    extra: 'A false positive is an alert on harmless activity. A false negative is an attack that raised no alert. Tuning trades one for the other: loosening a rule cuts noise and raises the chance of a miss. An inline device also needs a failure decision. Fail open keeps traffic flowing without inspection. Fail closed stops traffic until the device recovers.',
    example: 'A new anomaly rule on outbound traffic raises 400 alerts a day. The analyst finds that 390 come from one backup server that started sending nightly copies to a new cloud storage service. Switching the rule off would hide the other 10. Instead the analyst adds an exception for that server, that destination and that time window. The next day there are 10 alerts, and one is a workstation sending data to an unknown address at 03:00. The rule now covers less traffic, but the part it still covers is the part worth reading.',
    tips: [
      'Before an IPS starts blocking, run it in monitor mode and review what it would have stopped. Questions that ask what to do first before enabling blocking usually want this step.',
      'A sensor only sees traffic that passes it. One at the internet edge says nothing about movement between internal servers.',
      'A network sensor cannot read encrypted content unless the traffic is decrypted for it. Otherwise, look for an answer that uses a host-based sensor or traffic metadata.',
      'If the scenario stresses an unknown or zero-day attack, a signature-only answer is usually wrong. If it stresses analyst overload, look for tuning, not for more sensors.'
    ],
    links: [{ href: 'endpoint-detection-and-response.html', label: 'Endpoint detection and response' }, { href: 'log-analysis-and-event-triage.html', label: 'Log analysis and event triage' }]
  },

  'cism/network': {
    title: 'Network security decisions an information security manager owns',
    intro: [
      'CISM does not ask you to configure a firewall. It asks what the information security manager should decide, recommend or check when a network choice affects business risk. In most questions the technical answers are all plausible, and the right one is the step that ties the control to a business need, a risk owner and a way of knowing that it works.'
    ],
    table: {
      head: ['Network decision', 'Risk it reduces', 'What the manager settles'],
      rows: [
        ['Segmentation', 'An attacker moving from one compromised system to the rest', 'Which systems are critical enough to separate, and who approves the rules between zones'],
        ['Zero trust access', 'Trusting a device because of where it is connected', 'Which applications go first, and what identity and device checks are required'],
        ['Remote access', 'Internal services exposed to unmanaged devices and stolen passwords', 'Who may connect, from which devices, and with what authentication'],
        ['Third-party connections', 'A supplier’s compromise reaching your network', 'Contract terms, the least access that works, and how often it is reviewed'],
        ['Monitoring', 'An intrusion that nobody notices', 'What is watched, who responds, and what is reported to management']
      ]
    },
    extra: 'The network team designs and operates these controls. The manager makes sure they follow from risk assessment and data classification, that exceptions are approved by the risk owner for a limited time, and that results are measured.',
    example: 'A manufacturer runs office computers and plant controllers on one flat network. A risk assessment shows that malware from a phishing email on an office computer could reach the controllers, and the plant director estimates that a stopped line costs 40,000 an hour. The manager does not start by choosing a firewall. The manager presents the risk and the cost of separating the two networks to the plant director, who owns the risk and approves the spending. The network team builds the separation. The manager then reports one figure each quarter: the number of connections still allowed between the office and the plant, each with a named owner.',
    tips: [
      'When the question asks what to do first, understanding the business requirement or assessing the risk usually comes before selecting a technology.',
      'Protection should follow the value of what is on each part of the network. An answer that applies the strongest control everywhere ignores cost and is rarely the best one.',
      'An exception to a network standard is a risk acceptance. The business owner of the risk approves it, not the network administrator.',
      'If two answers are both technical, prefer the one that limits how far a compromise can spread.'
    ],
    links: [{ href: 'security-architecture-and-defense-in-depth.html', label: 'Security architecture and defense in depth' }, { href: 'cloud-security-and-shared-responsibility.html', label: 'Cloud security and shared responsibility' }]
  },

  'csslp/data-classification-and-handling-requirements': {
    title: 'Turning data classification into software requirements',
    intro: [
      'In the requirements phase, classification answers two questions for each piece of data the software will touch: how sensitive is it, and which rules apply to it? The answers become handling requirements that a developer can build and a tester can check. CSSLP questions on this topic usually test the order of the work. You classify first, and the controls follow from the classification.'
    ],
    table: {
      head: ['What classification finds', 'Requirement it produces', 'How it is verified'],
      rows: [
        ['Payment card data', 'Do not keep the card security code after authorisation, and make the stored card number unreadable', 'Review the data model and inspect what is actually stored'],
        ['Personal data', 'Collect only the fields the purpose needs, set a retention period and provide deletion', 'Test that deletion removes the record when the period ends'],
        ['Internal business data', 'Limit access to authenticated staff in defined roles', 'Authorisation tests for each role'],
        ['Public data', 'Allow only approved publishers to change it', 'Test that an ordinary user cannot alter published content']
      ]
    },
    extra: 'Handling requirements cover the whole life of the data: collection, display, storage, transfer, logs, backups, test environments and disposal. Logs and test databases are where sensitive data most often ends up without anyone deciding it should.',
    example: 'A team is specifying a clinic booking app. The business owner classifies three items. The list of open appointment slots is internal. A booked appointment, with the patient’s name and phone number, is personal data. The reason for the visit is health data, the most sensitive level in the organisation’s policy. From that, the team writes requirements for the reason field: it is encrypted in storage, it is left out of application logs and reminder messages, only the treating staff role can read it, and test environments use made-up records. Each requirement gets an entry in the traceability matrix with the test that proves it. Nobody has chosen an encryption algorithm yet, and that is the right order.',
    tips: [
      'The business data owner decides the classification. The development team applies it and should not set it alone.',
      'If an answer selects a control such as an algorithm or an access matrix before the data is classified, it is usually out of order.',
      'Several harmless fields can become sensitive when combined. Classify the combined record as well as each field.',
      'Public data still has a requirement. Its confidentiality does not matter, but its integrity does.'
    ],
    links: [{ href: 'privacy-requirements-and-data-retention.html', label: 'Privacy requirements and data retention' }, { href: 'cryptographic-and-key-management-requirements.html', label: 'Cryptographic and key management requirements' }]
  },

  'cisa/hardware': {
    title: 'What an IS auditor checks across the life of hardware',
    intro: [
      'CISA treats hardware as an asset with a life: it is bought, run, maintained, replaced and disposed of. The auditor does not choose the equipment or fix it. The auditor checks that management controls each stage and can show evidence. Most questions describe a weakness at one stage and ask what the auditor should do or what the greatest concern is.'
    ],
    table: {
      head: ['Stage', 'Control the auditor expects', 'Evidence to look for'],
      rows: [
        ['Acquisition', 'A business need, written requirements and an approved selection', 'Business case, evaluation criteria and sign-off'],
        ['Operation and maintenance', 'Preventive maintenance to the vendor’s schedule and a current support contract', 'Maintenance logs, contract dates, availability and error reports'],
        ['Capacity', 'Use is monitored and future need is forecast', 'Utilisation reports and a capacity plan'],
        ['End of support', 'Known dates, with a replacement plan or an accepted risk and compensating controls', 'Inventory with support dates, risk register entries and approvals'],
        ['Disposal', 'Data is sanitised before equipment leaves, and the disposal is recorded', 'Sanitisation certificates matched to the inventory']
      ]
    },
    extra: 'An accurate inventory supports every stage. Without one, management cannot show which equipment is supported, maintained or disposed of, so a missing or unreliable inventory is often the more basic finding.',
    example: 'An auditor samples 30 servers from the inventory and finds 4 that the vendor no longer supports. Three are in the risk register: the business owner accepted the risk, the servers sit on an isolated network segment and replacement is funded for next year. The fourth appears nowhere. The finding is the fourth server, because nobody has assessed or accepted that risk. The auditor also walks the data centre, picks 5 machines from the racks and looks for them in the inventory. One is missing from the list. Testing from the list to the floor and from the floor to the list finds different errors.',
    tips: [
      'Unsupported hardware is not automatically a finding. First establish whether the risk was assessed, accepted at the right level and reduced by other controls.',
      'The auditor evaluates before recommending. An answer that tells management to replace or disconnect equipment straight away usually skips a step.',
      'Deleting files or formatting a disk does not sanitise it. The method should match the sensitivity of the data the equipment held.',
      'Preventive maintenance is judged against the vendor’s recommendations. Look at the maintenance record, then at the downtime it was meant to prevent.'
    ],
    links: [{ href: 'it-asset-management.html', label: 'IT asset management' }, { href: 'capacity-and-performance-management.html', label: 'Capacity and performance management' }]
  },

  'secplus/data-types': {
    title: 'Security+ data types: which label fits the data?',
    intro: [
      'Security+ expects you to recognise a data type from a short description. The type says what the data is and which rules come with it. That is a different question from its classification, which says how sensitive it is. Most questions give a scenario and four labels, and more than one label can look right until you read what the question actually asks for.'
    ],
    table: {
      head: ['Data type', 'What marks it out', 'Example'],
      rows: [
        ['Regulated', 'A law or a binding standard says how it must be handled', 'Patient records, payment card numbers'],
        ['Trade secret', 'Its value depends on staying secret, and it is protected by secrecy and agreements', 'A recipe, a pricing model'],
        ['Intellectual property', 'Creative or inventive work the organisation owns, often registered', 'Patented designs, copyrighted code, trademarks'],
        ['Legal information', 'Contracts, case material and advice from lawyers', 'Documents held for a court case'],
        ['Financial information', 'Accounts, banking and payment details', 'Unreleased results, payroll bank details'],
        ['Human-readable and non-human-readable', 'Whether a person can read it directly or a program is needed', 'A printed report; a binary file or a barcode']
      ]
    },
    extra: 'Classification labels are separate. Common ones are public, private, sensitive, confidential, restricted and critical. A patient record is regulated data (the type) and is usually classified confidential or restricted (the level). If the question asks how carefully to handle something, it wants the classification. If it asks what the data is or which rule governs it, it wants the type.',
    example: 'A hospital holds five items. Patient test results are regulated data, because health privacy law sets the handling rules. Its method for scheduling operating theatres, shared only under a non-disclosure agreement, is a trade secret. Its published patent for a monitoring device is intellectual property, and anyone can read it. A supplier contract that is now in dispute is legal information. Staff bank details for payroll are financial information, and personal data as well. One item can carry two labels, so answer with the one the question points to.',
    tips: [
      'A patent is published in exchange for protection. A trade secret is never registered and loses its protection once it becomes public. Sharing it under a non-disclosure agreement keeps it protected.',
      'Payment card data is regulated by PCI DSS, an industry standard that the card brands and acquiring banks enforce through contracts. It is not a law.',
      'Non-human-readable data still needs protection, because software can decode it.',
      'When two labels fit, look for the word in the question that narrows it: the governing standard, the owner, or the harm if it leaks.'
    ],
    links: [{ href: 'data-protection-methods.html', label: 'Data protection methods' }, { href: 'asset-management.html', label: 'Asset management' }]
  },

  // The next six by impressions at positions 10 to 20 in the same report, leaving out pages in a running experiment.
  'cdpse/privacy-in-cloud': {
    title: 'Who answers for personal data once it is in the cloud',
    intro: [
      'Moving personal data to a cloud service changes who operates the systems. It does not change who is accountable for the data. The customer normally remains the controller, which decides why and how the data is used, and the provider acts as a processor that follows the customer’s instructions. CDPSE questions on this topic test whether you can tell the two sets of duties apart and whether you find out where the data goes before you configure anything.'
    ],
    table: {
      head: ['Question', 'Who settles it', 'What the privacy engineer checks'],
      rows: [
        ['Why is the data processed, and for how long?', 'The customer, as controller', 'Purpose and retention are recorded before any data is loaded'],
        ['Where is the data stored, and who can reach it?', 'The customer picks regions; the provider discloses its locations and sub-processors', 'Region settings, the sub-processor list and the basis for any transfer abroad'],
        ['Who holds the encryption keys?', 'Either party, depending on the service and the options chosen', 'Whether provider staff can read the data, and who can use the keys'],
        ['What happens when the contract ends?', 'The contract', 'Return and deletion terms, including backups'],
        ['Who reports a breach?', 'The provider tells the customer; the customer tells regulators and, where the law requires it, the people affected', 'The provider’s notice period leaves time to meet the legal deadline']
      ]
    },
    extra: 'The same thinking applies to third-party code inside your own product, such as an analytics kit in a mobile app or marketing tags on a website. Each one can send personal data to another company. Before it ships, find out what it collects, where it sends the data and what the vendor may do with it.',
    example: 'A retailer moves a loyalty database with 2 million members to a hosted customer system. The privacy engineer reviews the setup before migration and finds three things. The default storage region is in another country. The provider’s support staff can open customer records while troubleshooting. Deleted records stay in backups for 90 days. The engineer selects the in-country region, turns on the option that makes support access need the retailer’s approval and leaves a log, and records the 90-day backup period in the retention schedule and the privacy notice. The impact assessment and the record of processing are updated. None of these steps could be left to the provider, because the provider does not know what the retailer promised its members.',
    tips: [
      'Accountability stays with the controller. An answer that says the provider is now responsible for compliance is usually a trap.',
      'When the question asks what to do first, mapping what data is involved and where it flows usually comes before choosing a control.',
      'Encryption with keys the provider manages protects against outsiders and lost disks. It does not stop the provider from reading the data.',
      'Storing data in a chosen region does not settle by itself which countries’ laws can reach it. Check who operates the service and from where.'
    ],
    links: [{ href: 'privacy-enhancing-technologies.html', label: 'Privacy-enhancing technologies' }, { href: 'encryption-of-data-at-rest.html', label: 'Encryption of data at rest' }]
  },

  'csslp/build-integrity-and-frameworks-such-as-slsa': {
    title: 'SLSA build levels and what each one proves',
    intro: [
      'Build integrity means that the artifact you ship was produced from the source you intended, by the process you intended, with nothing added on the way. SLSA (Supply-chain Levels for Software Artifacts) describes how much evidence of this a build gives. Its central idea is provenance: verifiable information about where, when and how an artifact was built. CSSLP questions usually ask what a given level requires or what a piece of evidence does and does not show.'
    ],
    table: {
      head: ['Build level', 'What it requires', 'What a consumer can conclude'],
      rows: [
        ['Level 1', 'A consistent build process that produces provenance', 'How the artifact was built is documented, but the record could be incomplete or forged'],
        ['Level 2', 'A hosted build platform that generates and signs the provenance', 'The provenance came from the platform, not from one person’s machine, and changes to it are detectable'],
        ['Level 3', 'A hardened platform: builds are isolated from each other, and signing keys are out of reach of the build steps', 'One build cannot alter another or forge the provenance, so the record can be trusted even if a build job is hostile']
      ]
    },
    extra: 'Provenance is different from a software bill of materials. A bill of materials lists what is inside an artifact. Provenance says how the artifact came to exist: which builder, which source repository and commit, and which build instructions. Provenance only helps when someone verifies it before use and compares it with what they expect.',
    example: 'A team releases a library that one maintainer builds on her laptop and signs with her own key. If the laptop is compromised, users get a correctly signed but altered artifact. The team moves the build to a hosted pipeline that signs provenance for every release, which is Level 2. A review then finds that a build job started from an outside contribution could read the signing secret. The team moves signing into the platform, outside any job, and isolates each build, which is Level 3. Their deployment check now rejects any artifact whose provenance names a different builder or repository. Months later someone uploads a package using stolen publishing credentials. It has no provenance from the expected builder, so the check refuses it.',
    tips: [
      'A signature shows who signed. Provenance shows how and where the artifact was built. A developer signing on a laptop does not raise the build level.',
      'The build levels do not require reproducible builds or two-person review of source changes. Those are useful, but they answer a different question.',
      'A higher level gives more assurance that the build platform and its record were not tampered with. It does not say the source or the build instructions are safe, or that the code is free of vulnerabilities.',
      'If the scenario asks whether known vulnerabilities are exploitable in a product, it is describing a VEX statement, not provenance.'
    ],
    links: [{ href: 'code-and-artifact-provenance.html', label: 'Code and artifact provenance' }, { href: 'supply-chain-risk-management-for-software.html', label: 'Supply chain risk management for software' }]
  },

  'crisc/endpoint': {
    title: 'Endpoint risk: controls and the indicators that show they work',
    intro: [
      'Laptops, phones and servers are where users, data and attackers meet. CRISC does not ask you to run the endpoint tools. It asks whether the risk is identified, whether the control fits the risk, whether someone owns what is left over, and how you would know early that the risk is rising. A measure that warns of rising risk is a key risk indicator (KRI). A measure of whether a control is working is a key control indicator (KCI), and the two are usually reported together.'
    ],
    table: {
      head: ['Endpoint risk', 'Typical control', 'Indicator to track'],
      rows: [
        ['Unpatched software', 'Patching with deadlines set by severity', 'Share of endpoints missing a critical patch past its deadline'],
        ['Configuration drift', 'An approved secure baseline and automated checks against it', 'Share of endpoints that deviate from the baseline'],
        ['Lost or stolen device', 'Full-disk encryption and remote wipe', 'Share of laptops encrypted; lost devices that were not'],
        ['Malware', 'Endpoint detection and response, and no routine administrator rights', 'Endpoints without a working agent; users with local administrator rights'],
        ['Personal devices', 'A policy with minimum requirements, enforced by device management', 'Unmanaged devices that reach corporate data']
      ]
    },
    extra: 'An exception to the baseline is a risk decision. It should be documented, approved by the risk owner, limited in time and supported by a compensating control. The administrator who needs the exception should not be the person who approves it.',
    example: 'A monthly report shows that 94% of 2,000 laptops met the patch deadline, against a threshold of 95%. The risk practitioner asks which 120 did not. Eighty belong to field engineers who rarely connect to the office network. Forty run a laboratory application that breaks with the update. These are two causes and they need two responses. For the first group the control itself is weak, so patches are delivered over the internet. For the second, the head of the laboratory accepts the risk for 90 days while the vendor fixes the application, and those machines are moved to a separate network segment. The risk register records both, and the breach of the threshold is reported to the risk owner.',
    tips: [
      'Check what the policy and the baseline require before choosing a tool. A gap is measured against a stated requirement.',
      'When configurations drift because of undocumented changes, the root cause is usually weak change management. Resetting the machines treats the symptom.',
      'The business owner of the risk accepts it. IT operates the control and the risk practitioner advises and reports.',
      'A leading indicator warns before the loss, such as the share of unpatched devices. A lagging indicator counts what already happened, such as infections last month. A good set has both, and the leading ones are what let the owner act in time.'
    ],
    links: [{ href: 'network-security-architecture-and-segmentation.html', label: 'Network security architecture and segmentation' }, { href: 'identity-and-access-management-and-privileged-access-controls.html', label: 'Identity and access management and privileged access' }]
  },

  'ccsp/capacity': {
    title: 'Capacity, availability targets and SLAs in cloud operations',
    intro: [
      'Capacity management in the cloud is about having enough resources when demand arrives without paying for idle ones. The provider manages the physical capacity. The customer still has to set targets, configure scaling, watch its own limits and read what the contract actually promises. CCSP questions mix these together, so it helps to keep the terms apart.'
    ],
    table: {
      head: ['Term', 'What it is', 'Example'],
      rows: [
        ['Service level indicator (SLI)', 'The thing that is measured', 'Share of requests answered successfully'],
        ['Service level objective (SLO)', 'The target for that measure', '99.95% of requests succeed over 30 days'],
        ['Service level agreement (SLA)', 'A commitment to a customer, with consequences if it is missed', '99.9% monthly availability, with service credits below that'],
        ['Quota', 'A ceiling the provider sets on what one account may use', '20 instances in a region'],
        ['Autoscaling', 'A rule that adds or removes capacity as load changes', 'Add an instance when average processor use passes 70%']
      ]
    },
    extra: 'Availability targets are easier to judge as minutes. A 30-day month has 43,200 minutes. At 99% the service may be down for 432 minutes, about 7 hours. At 99.9% it is about 43 minutes, and at 99.99% about 4 minutes. When a request has to pass through two components that each offer 99.9%, the combined figure is lower, about 99.8%.',
    example: 'A payroll service runs on 6 instances for most of the month and needs about 30 on the last two days. The team sets an autoscaling rule and considers the job done. At month end the service scales to 20 instances and stops, because the account’s quota for that region is 20. Response times climb and the team misses its own objective. The provider has not broken its agreement: the platform was available, and the customer reached a limit on its own account. The team asks for a higher quota well before the next month end, runs a load test up to the expected peak, and adds an alert when use reaches 80% of any quota. It also sets a maximum for autoscaling so that a flood of bogus requests cannot run up an unlimited bill.',
    tips: [
      'The business impact analysis sets the availability target. The provider’s standard commitment only tells you what is on offer.',
      'Service credits are a small refund. They do not cover the business loss, so the risk of downtime stays with the customer.',
      'Elasticity has limits: account quotas, the provider’s capacity in a region, and your own budget.',
      'Watching usage and configuring scaling are the customer’s jobs in every service model that lets the customer set them.'
    ],
    links: [{ href: 'business-continuity-and-disaster-recovery-operations-and-testing.html', label: 'Business continuity and disaster recovery operations' }, { href: 'operational-controls-and-standards.html', label: 'Operational controls and standards' }]
  },

  'issap/vulnerability': {
    title: 'Vulnerability management from the architect’s seat',
    intro: [
      'An architect rarely applies a patch. The architect decides how findings are ranked, what happens when a fix is not possible, and how the design keeps the number of exposed weaknesses low in the first place. ISSAP questions on vulnerabilities usually hinge on one of those three decisions, and often on the fact that a severity score is not the same thing as risk.'
    ],
    table: {
      head: ['Signal', 'What it tells you', 'What it leaves out'],
      rows: [
        ['CVSS Base score', 'How severe the flaw is in itself', 'Whether anyone is exploiting it and whether your system can be reached'],
        ['Evidence of exploitation', 'Attackers are using the flaw now', 'Whether you are exposed to them'],
        ['EPSS score', 'An estimate of how likely exploitation is in the next 30 days', 'What a successful attack would cost you'],
        ['Asset criticality', 'What the business loses if the system fails or leaks', 'How likely that is'],
        ['Exposure', 'Whether the flaw can be reached: from the internet, across a segment, only after sign-in', 'How bad the flaw is']
      ]
    },
    extra: 'Some systems cannot be patched on demand: a certified medical device, an industrial controller, an appliance the vendor maintains. The architect then designs compensating controls, such as placing the system in its own segment, allowing only the connections it needs, filtering the vulnerable protocol and adding monitoring. The arrangement is recorded as an exception with an owner and a review date.',
    example: 'Three findings arrive in the same week. The first scores 9.8 and sits on an internal test server that holds no sensitive data and can only be reached from the administrators’ network. Nobody is known to be exploiting it. The second scores 7.5 and sits on the internet-facing remote access gateway, and it is on a public list of flaws under active attack. The gateway goes first, although its score is lower. The third is a laboratory analyser whose controller runs an operating system that no longer gets fixes, and the vendor will not support any change. The architect puts it in a separate segment with two permitted connections, adds monitoring and sets a review in six months.',
    tips: [
      'Ranking by CVSS Base score alone is the usual wrong answer. Combine severity with exploitation, exposure and the value of the asset.',
      'Where lives or physical processes depend on a system, safety and continued operation come before removing the weakness. Isolate and monitor; do not switch it off.',
      'Design reduces the workload: fewer exposed services, standard builds and segmentation mean fewer urgent patches.',
      'A scanner reports only on what it can see. Assets missing from the inventory, and scans without credentials, hide findings.'
    ],
    links: [{ href: 'network-segmentation-and-microsegmentation-design.html', label: 'Network segmentation and microsegmentation design' }, { href: 'operational-technology.html', label: 'Operational technology' }]
  },

  'securityx/governance-frameworks': {
    title: 'Security governance frameworks: how to tell them apart',
    intro: [
      'Framework questions on SecurityX are recognition questions. The scenario gives a few details, such as a certificate, a list of functions or a family of controls, and you name the document. It helps to sort the frameworks by what kind of thing each one is: a set of requirements, a catalogue of controls, a list of outcomes or a process.'
    ],
    table: {
      head: ['Framework', 'What kind of thing it is', 'Clue in the question'],
      rows: [
        ['ISO/IEC 27001', 'Requirements for an information security management system; organisations can be certified against it', 'Certification, Statement of Applicability, continual improvement (often described as Plan-Do-Check-Act)'],
        ['ISO/IEC 27002', 'Guidance on controls; the 2022 edition groups them into four themes', 'Organizational, people, physical and technological controls'],
        ['NIST Cybersecurity Framework 2.0', 'Outcomes grouped under six functions', 'Govern, Identify, Protect, Detect, Respond, Recover'],
        ['NIST SP 800-53', 'A detailed catalogue of security and privacy controls in families', 'Control families such as access control and incident response, United States federal systems'],
        ['NIST Risk Management Framework', 'A process of steps for managing risk to a system', 'Prepare, Categorize, Select, Implement, Assess, Authorize, Monitor'],
        ['COBIT 2019', 'Governance and management of enterprise IT as a whole', 'Governance versus management objectives, alignment with business goals'],
        ['CIS Controls', 'A prioritised list of 18 controls', 'Implementation Groups 1, 2 and 3']
      ]
    },
    extra: 'Organisations combine these. A common pattern is to describe the programme to executives with the Cybersecurity Framework, choose detailed controls from ISO/IEC 27002 or SP 800-53, and certify the management system against ISO/IEC 27001. Published mappings show how the controls in one correspond to another.',
    example: 'A software company gets four requests in one quarter. Its largest customer wants independent proof that security is managed, so the company plans ISO/IEC 27001 certification. The board wants one page that shows where the programme stands, so the security lead reports current and target states under the six Cybersecurity Framework functions. The engineers want to know which safeguards to build first, so they start with Implementation Group 1 of the CIS Controls. A bid for a United States federal contract asks for controls from SP 800-53, selected and authorised through the Risk Management Framework. These are four different needs and each gets a different document. None of the four replaces the others.',
    tips: [
      'You certify against 27001 and consult 27002. An answer that certifies against 27002 is wrong.',
      'The Cybersecurity Framework describes outcomes and is voluntary for most organisations. It is not a control catalogue.',
      'The Risk Management Framework is a sequence of steps that ends in an authorisation decision and continues with monitoring. The Cybersecurity Framework has functions, not steps.',
      'The choice of framework follows the requirement: a law, a contract or a business goal. Popularity is not a reason.'
    ],
    links: [{ href: 'security-program-governance.html', label: 'Security program governance' }, { href: 'regulatory-and-legal-compliance.html', label: 'Regulatory and legal compliance' }]
  }
};
