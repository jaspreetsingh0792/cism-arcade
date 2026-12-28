/**
 * Full lessons on CISM topic pages, keyed by exam/slug. The app links to them from js/lessons.js (test/lessons.test.js keeps both in step).
 * Original text. Incident facts come only from the reports listed under `sources`, read on CHECKED; keep fact and opinion apart.
 */
export const CHECKED = '28 December 2026';

export const LESSONS = {
  'cism/roles': {
    title: 'Security roles and responsibilities: who decides, who owns, who does',
    goal: 'After this lesson you can say who approves, who owns, who carries out and who checks a security decision, and why mixing those up causes breaches.',
    sections: [
      { h: 'Start with the difference between accountable and responsible', p: [
        'Governance is mostly about decisions: who may take them, and who answers for the result. Two words carry most of the weight. The responsible person does the work. The accountable person owns the outcome and cannot pass that ownership on. Work can be shared or outsourced. Accountability stays with one named person.',
        'A RACI chart writes this down for each activity: responsible, accountable, consulted and informed. Several people can be responsible. Only one should be accountable, because when three people own a result, each of them can assume another is watching it.'
      ] },
      { h: 'Follow a decision down from the board', p: [
        'The board sets direction. It approves the strategy and the risk appetite, asks for evidence and holds management to account. It does not run security. Senior management turns that direction into objectives, budget and authority. A steering committee brings business units, IT, legal and security together to agree priorities and settle conflicts.',
        'The information security manager, often called the CISO, designs and runs the programme, advises on risk and reports on performance. The manager recommends. The owner of the affected business process decides whether a risk is acceptable, because the owner gains the benefit and carries the loss.'
      ] },
      { h: 'Owners, custodians and users', p: [
        'A data owner is a business leader, not a technician. The head of HR usually owns employee data and decides how it is classified, who may use it and how long it is kept. A custodian, usually IT, applies those decisions: storage, backups and access settings. Users follow the rules and report problems.',
        'This explains a common exam trap. IT holds the database, so it looks like the owner. But IT cannot judge what a leaked salary file would cost the business, so it cannot decide how much protection the file deserves.'
      ] },
      { h: 'Why the reporting line matters', p: [
        'Security sometimes has to tell IT that a system is not ready. If the security manager reports to the person whose deadline is at risk, that message may be softened before it reaches senior management. Many organisations therefore have security report outside IT, for example to a chief risk officer or the CEO.',
        'Moving the box on the chart is not enough. Independence without a working link to IT creates a different failure: policy on one side, operations on the other, and nobody checking that one reached the other. A good structure gives security a clear route to senior management and a regular, documented way of working with IT.'
      ] }
    ],
    table: { head: ['Role', 'Decides or owns', 'Does not do'], rows: [
      ['Board', 'Strategy, risk appetite, oversight', 'Choose tools or run operations'],
      ['Senior management', 'Objectives, resources, authority', 'Hand accountability to a supplier'],
      ['Steering committee', 'Priorities across business units', 'Replace the board'],
      ['Security manager', 'The programme, advice and reporting', 'Accept risk for a business unit'],
      ['Data or process owner', 'Classification, access, risk acceptance', 'Configure the servers'],
      ['Custodian (often IT)', 'Applying the owner’s decisions', 'Set the classification'],
      ['Internal audit', 'Independent assurance', 'Design the controls it will audit']
    ] },
    example: [
      'An online retailer wants to launch a new payment page on Friday. Testing finds a serious flaw. The project manager asks the security manager to “sign off the risk”.',
      'The security manager should not sign. The page belongs to the head of e-commerce, who owns the revenue and would own the loss. The security manager explains the flaw in business terms, sets out the options (delay, launch without the affected feature, or add a temporary control) and says which one fits the risk appetite. The head of e-commerce decides, within the limits set by senior management. If the remaining risk is above those limits, the decision goes up a level. Whatever is decided is recorded with a name and a review date.'
    ],
    incident: {
      title: 'Equifax, 2017: a security team and an IT team with a gap between them',
      what: [
        'Attackers got into a dispute portal at the credit agency Equifax through a known flaw in Apache Struts that had not been patched there. The US House Oversight Committee’s staff report says the attack lasted 76 days and affected 148 million people.',
        'The report found that a device meant to inspect the portal’s traffic had been inactive for 19 months because its security certificate had expired. Staff saw suspicious traffic as soon as the certificate was renewed. More than 300 certificates had been allowed to expire, 79 of them for monitoring business-critical domains.',
        'The committee traced part of this to structure. The chief security officer reported to the chief legal officer instead of the chief information officer. The report describes a lack of accountability and no clear lines of authority in IT management, which left a gap between writing policy and carrying it out.'
      ],
      lessons: [
        'A patch policy needs a named owner for each system, and proof that the patch was applied.',
        'Separating security from IT is only safe when someone is accountable for the hand-over between them.',
        'Certificates, monitoring devices and other quiet controls need owners too. A control nobody owns can fail without anyone noticing.'
      ],
      sources: [{ href: 'https://oversight.house.gov/wp-content/uploads/2018/12/Equifax-Report.pdf', label: 'US House Oversight Committee staff report, December 2018 (PDF)' }]
    },
    exam: [
      'If the question asks who accepts a risk, look for the business or process owner, not security or IT.',
      'If it asks who approves the strategy or risk appetite, look for the board or senior management.',
      'If two answers both sound right, prefer the one that keeps a single accountable person.',
      'If a supplier runs the service, the organisation is still accountable for its data.'
    ],
    check: [
      { q: 'IT stores the customer database. Who decides how the data is classified?', a: 'The data owner, usually the business leader responsible for that data. IT is the custodian and applies the decision.' },
      { q: 'A RACI chart lists three people as accountable for patching. What is wrong?', a: 'Nobody clearly owns the outcome. Several people can be responsible, but one should be accountable.' },
      { q: 'Why not simply have security report to IT?', a: 'IT may be judged on speed and cost, so bad news about risk can be softened. Security needs a route to senior management that does not depend on the team it is assessing.' }
    ],
    links: [{ href: 'roles-and-responsibilities-of-the-board.html', label: 'Roles and responsibilities of the board' }, { href: 'risk-treatment-options.html', label: 'Risk treatment options' }]
  },

  'cism/risk-treatment-options': {
    title: 'Risk treatment: avoid, mitigate, transfer or accept',
    goal: 'After this lesson you can choose between the four treatments, show that a control is worth its cost, and record an acceptance so it does not become a forgotten risk.',
    sections: [
      { h: 'Treatment comes after assessment', p: [
        'You can only treat a risk you understand. First identify the asset, the threat and the weakness. Then judge likelihood and impact. Then compare the result with the risk appetite. If the risk is already inside the appetite, more spending may be waste. If it is outside, something has to change.',
        'The security manager prepares the options and recommends one. The risk owner chooses.'
      ] },
      { h: 'The four choices', p: [
        'Avoid means stopping the activity that creates the risk. It removes the risk and also the benefit. Mitigate means adding controls that lower the likelihood, the impact or both. Transfer, sometimes called sharing, moves part of the financial loss to another party, for example an insurer. Accept means knowingly carrying the risk without further action.',
        'Real plans often combine them. A company may reduce the chance of ransomware with better access control, insure part of the remaining loss, and accept what is left.'
      ] },
      { h: 'Transfer does not move accountability', p: [
        'Insurance can pay for some of the damage. It does not restore trust, and it does not make an illegal activity legal. A supplier contract can assign costs and duties, but customers and regulators will still look to the organisation that collected the data.'
      ] },
      { h: 'Check that the control is worth it', p: [
        'A common method compares yearly loss before and after the control. Single loss expectancy (SLE) is the cost of one event. Annualised rate of occurrence (ARO) is how often you expect it per year. Multiply them to get the annualised loss expectancy (ALE).',
        'The value of a control is the ALE before, minus the ALE after, minus the yearly cost of the control. A positive number supports the control. The inputs are estimates, so treat the answer as one argument in the decision and not as proof. Legal duties and safety can require a control even when the sum is negative.'
      ] },
      { h: 'Accept on purpose, with an end date', p: [
        'What remains after treatment is residual risk. Someone with the right authority must accept it, in writing, with the reason and a review date. Acceptance is not closure. The business changes, attackers change, and a sensible exception in one year can be the way in three years later.',
        'Also add the small ones together. Ten accepted low risks on the same system may be one high risk that nobody has looked at as a whole.'
      ] }
    ],
    table: { head: ['Treatment', 'Choose it when', 'Example', 'Watch out for'], rows: [
      ['Avoid', 'The risk is far above appetite and the activity is not essential', 'Drop a feature that collects passport scans', 'The benefit is lost too'],
      ['Mitigate', 'A control lowers the risk at a sensible cost', 'Multifactor sign-in on remote access', 'Paying more than the risk is worth'],
      ['Transfer', 'The loss is rare, large and mostly financial', 'Cyber insurance', 'Assuming accountability moved as well'],
      ['Accept', 'The risk is within appetite, or treatment costs more than the loss', 'An old printer on an isolated network', 'No owner, no reason, no review date']
    ] },
    example: [
      'An invented company runs a web shop. One outage from an attack costs about €200,000, and the team expects one every four years. The ALE is €200,000 × 0.25 = €50,000 a year.',
      'A protection service costs €15,000 a year and should cut the rate to one outage in twenty years. The new ALE is €200,000 × 0.05 = €10,000. The value is €50,000 − €10,000 − €15,000 = €25,000 a year, so the service is easy to justify.',
      'A second service costs €60,000 and would remove the risk completely. It would save €50,000 and cost €60,000. It gives stronger security and is still the worse choice, unless a law or contract demands it. The shop buys the first service, and the owner of the web shop formally accepts the remaining €10,000 a year of expected loss.'
    ],
    incident: {
      title: 'British Library, 2023: an accepted gap that grew',
      what: [
        'In October 2023 a ransomware group attacked the British Library, copied about 600 GB of files and encrypted or destroyed much of its server estate. The Library did not pay.',
        'Its own public review says the first unauthorised access it detected was on a server that let outside partners and IT administrators in remotely. When the Library introduced multifactor authentication in 2020, access to its internal domain was left out for reasons of practicality, cost and the effect on other programmes. The gap was raised as a risk, but the review says the possible consequences were perhaps under-appraised.',
        'The review cannot say for certain how the attackers got in. It considers it likely that the missing multifactor authentication helped them. It also says risks above appetite were escalated properly, but that the Library was less good at seeing how many low-level risks it carried in total.'
      ],
      lessons: [
        'Leaving a system out of a control programme is a risk acceptance. It needs an owner, a reason and a date for looking again.',
        'Compensating controls help, but ask whether they stop the same attack. Hardening a server does not stop someone who signs in with a stolen password.',
        'Review old acceptances when use changes. The Library’s remote access grew during the pandemic, after the server had been installed.'
      ],
      sources: [{ href: 'https://www.bl.uk/home/british-library-cyber-incident-review-8-march-2024.pdf', label: 'British Library, “Learning lessons from the cyber-attack”, 8 March 2024 (PDF)' }]
    },
    exam: [
      'A technical fix offered before the risk has been assessed is usually too early.',
      'The strongest control is not automatically the best. Look for the one that brings risk within appetite at a sensible cost.',
      'Buying insurance or outsourcing is transfer. Installing a firewall is mitigation, even if a supplier runs it.',
      'After a risk is accepted, the next step is to record and monitor it.'
    ],
    check: [
      { q: 'A control costs €30,000 a year and lowers the ALE from €80,000 to €60,000. Is it justified on cost alone?', a: 'No. It saves €20,000 and costs €30,000. A legal or safety duty could still require it.' },
      { q: 'A company outsources payroll. Which risk stays with the company?', a: 'Accountability for its employees’ data, and the business impact if payroll fails. The contract only shares some of the cost.' },
      { q: 'What turns an exception into a proper risk acceptance?', a: 'A named owner with the authority to accept it, a written reason, and a review date.' }
    ],
    links: [{ href: 'risk-appetite.html', label: 'Risk appetite' }, { href: 'calculating-risk-values.html', label: 'Calculating risk values' }]
  },

  'cism/third-party-and-vendor-risk-assessment-and-due-diligence': {
    title: 'Third-party risk: from first assessment to a clean exit',
    goal: 'After this lesson you can match the depth of a supplier check to the risk, know what to put in the contract, and spot the supplier that could stop your whole business.',
    sections: [
      { h: 'Rank suppliers before you question them', p: [
        'A supplier list can run to hundreds of names. Sending all of them the same long questionnaire wastes time on the caterer and gives too little attention to the payroll provider. Sort suppliers first by inherent risk, which is the risk before any controls.',
        'Three questions do most of the work. What data will they hold or see? What access will they have to our systems? What stops working if they fail? The last one is easy to miss, because a supplier can hold none of your data and still be able to stop your business.'
      ] },
      { h: 'Do due diligence before you sign', p: [
        'Decide what you need to be sure of, then ask for evidence that fits. An independent audit report is stronger than a self-assessment, but read its scope. A report on the head office says nothing about the hosting service you are buying. Check the dates, the exceptions, and the controls the supplier expects you to run yourself.',
        'Your bargaining power is highest before signature. Requirements added afterwards tend to cost money or never happen.'
      ] },
      { h: 'Put it in the contract', p: [
        '“The supplier will follow best practice” cannot be measured. Useful clauses can be: security requirements that name a standard, a deadline in hours for reporting incidents, a right to audit or to receive audit reports, rules for subcontractors, recovery targets, where data may be stored, and how data is returned and deleted at the end.',
        'For software that can change your systems, add rules for updates: how they are tested, whether they are released in stages, and whether you can delay them.'
      ] },
      { h: 'Keep watching, then leave cleanly', p: [
        'Due diligence describes one day. Suppliers get bought, change hosting and lose staff. Review the critical ones on a schedule, and again after an incident or a large change. Track what they promised to fix.',
        'Plan the exit while the relationship is good. When it ends, remove access, recover your data, get confirmation of deletion, and check for shared accounts and keys that were never on the list.'
      ] },
      { h: 'Look one level further', p: [
        'Your supplier has suppliers. If three of your critical providers all depend on the same cloud region or the same tool, you have one point of failure that no single assessment will show. This is concentration risk. It belongs in the risk register, not in one supplier’s file.'
      ] }
    ],
    table: { head: ['Stage', 'Main question', 'Good evidence'], rows: [
      ['Rank', 'How much could this supplier hurt us?', 'Data, access and dependency rating'],
      ['Assess', 'Are their controls good enough for that risk?', 'Independent report whose scope covers the service'],
      ['Contract', 'What can we demand and measure?', 'Incident deadline, audit right, recovery targets, exit terms'],
      ['Monitor', 'Is it still true?', 'Scheduled reviews, tracked findings, incident reports'],
      ['Exit', 'Is anything left behind?', 'Access removed, data returned, deletion confirmed']
    ] },
    example: [
      'A hospital group is choosing an online booking system. The supplier offers an independent audit report and asks for a quick signature.',
      'The security manager first ranks the service as high risk: it holds patient names and appointment reasons, and clinics cannot take bookings without it. The report turns out to cover the supplier’s office network, not the booking platform. The manager does not reject the supplier. The group asks for evidence that covers the platform, writes a 24-hour incident notice and a recovery target into the contract, and prepares a paper booking process for a day without the system. The clinic director, who owns the service, then accepts the remaining risk.'
    ],
    incident: {
      title: 'CrowdStrike, July 2024: a trusted supplier, no attacker',
      what: [
        'On 19 July 2024 the security company CrowdStrike sent a faulty content update to its Falcon product on Windows computers. The computers crashed. Microsoft estimated that about 8.5 million Windows devices were affected, which was less than 1% of all Windows machines.',
        'CrowdStrike says it was not a cyberattack. The update supplied 21 input values where the software expected 20, which led to an invalid memory read. The company withdrew the file 78 minutes after release. Machines that had already crashed often needed hands-on repair, and those with encrypted disks could need a recovery key. CrowdStrike reported about 99% of Windows sensors back online by 29 July.',
        'Afterwards CrowdStrike said it would release this type of update in stages, starting with a small group, and give customers more control over when updates arrive.'
      ],
      lessons: [
        'Rank suppliers by what they can break, not only by what data they hold. Security tools often have the deepest access of all.',
        'Ask how updates are tested and released, and whether you can hold them back on critical systems.',
        'Your own recovery plan has to work without the supplier. Can you reach every machine, and are the recovery keys stored somewhere that is still running?'
      ],
      sources: [
        { href: 'https://www.crowdstrike.com/falcon-content-update-remediation-and-guidance-hub/', label: 'CrowdStrike remediation and guidance hub, with its incident review' },
        { href: 'https://blogs.microsoft.com/blog/2024/07/20/helping-our-customers-through-the-crowdstrike-outage/', label: 'Microsoft, 20 July 2024' }
      ]
    },
    exam: [
      'FIRST questions usually start with the data, access and importance of the service, before any report or clause.',
      'An audit report is only useful if its scope and dates match the service you use.',
      'Specific and measurable beats “industry best practice” in a contract.',
      'If a supplier has a problem, assess the effect on your business before you terminate.'
    ],
    check: [
      { q: 'A supplier holds no personal data. Can it still be critical?', a: 'Yes. If your business stops when it fails, or if it has deep access to your systems, it is critical.' },
      { q: 'A supplier sends a clean audit report. What do you check first?', a: 'Whether its scope and period cover the service you are buying. Then the exceptions, and the controls you are expected to run.' },
      { q: 'Why is an assessment from three years ago not enough?', a: 'It describes the supplier on one past date. Services, owners and threats have changed, so critical suppliers need regular review.' }
    ],
    links: [{ href: 'third-party.html', label: 'Third-party practice questions' }, { href: 'cloud-security-and-shared-responsibility.html', label: 'Cloud security and shared responsibility' }]
  },

  'cism/identity-and-access-management': {
    title: 'Identity and access management: the right access, for the right time',
    goal: 'After this lesson you can explain the access lifecycle, choose controls for powerful accounts, and see why one forgotten sign-in page can undo everything else.',
    sections: [
      { h: 'Four steps that are easy to mix up', p: [
        'Identification is a claim: “I am Priya”. Authentication proves it. Authorisation decides what Priya may do. Accounting records what she did. An access problem usually sits in one of these steps, and the fix depends on which one.',
        'Shared accounts break the last step. If five administrators use one login, a perfect log still cannot say who made the change.'
      ] },
      { h: 'Joiners, movers and leavers', p: [
        'Access should follow the job. People get it when they start, lose the old rights when they change role, and lose everything when they leave. Movers are the weak spot. Each new role adds rights, and nobody removes the old ones, so a long-serving employee may hold more access than the CEO. This is called privilege creep.',
        'The best trigger is the HR record. When HR marks someone as leaving, access should end without waiting for an email to IT. Contractors often have no HR record, so give their accounts an end date and a named sponsor.'
      ] },
      { h: 'Least privilege and separation of duties', p: [
        'Least privilege gives people only what their work needs. Separation of duties splits a risky task so no one person can complete it alone, such as creating a supplier and approving its payment. Role-based access helps with both by attaching rights to roles, but only if the roles are well designed. A badly designed role gives the same conflict to fifty people at once.'
      ] },
      { h: 'Stronger proof for stronger access', p: [
        'Multifactor authentication combines different types of factor: something you know, have or are. A password and a PIN are two of the same type, so they count as one factor. Some methods can still be phished, because a user can be tricked into typing a code into a false page. Hardware security keys and passkeys resist that, so use them first for administrators.',
        'Administrator rights should also be temporary. Just-in-time access grants them for an approved task and removes them afterwards. That is better than permanent rights with extra logging, because the exposure itself is gone.'
      ] },
      { h: 'Reviews belong to the business', p: [
        'Access reviews find what the process missed. The manager or data owner must do them, because only they know who needs what. Security runs the process and follows up. Watch for reviewers who approve 200 lines in a minute. A shorter list of risky rights gives a better review.'
      ] }
    ],
    table: { head: ['Problem', 'Better control', 'Why the tempting answer is weaker'], rows: [
      ['Leavers keep access', 'Removal triggered by the HR system', 'A quarterly review finds it weeks later'],
      ['Rights pile up over years', 'Remove old rights at each role change', 'More logging leaves the rights in place'],
      ['Permanent administrators', 'Just-in-time, approved access', 'Monitoring only sees the misuse'],
      ['Stolen passwords', 'Phishing-resistant multifactor sign-in', 'Longer passwords can still be stolen'],
      ['Shared admin login', 'Named accounts', 'A signed policy does not show who did it']
    ] },
    example: [
      'An insurer finds that 60 people have permanent administrator rights. One proposal is to review their logs every week. Another is to remove everyone’s rights today.',
      'The security manager takes a middle route. The team first finds out which rights are used and by whom. 35 people have not used them in 90 days, and their managers agree to remove them. The other 25 move to approved, time-limited access with security keys. Two emergency accounts stay, with sealed credentials and an alert on every use. The risk drops quickly and no system loses its support.'
    ],
    incident: {
      title: 'Change Healthcare, 2024: one portal without a second factor',
      what: [
        'Change Healthcare processes medical claims in the United States and belongs to UnitedHealth Group. UnitedHealth’s chief executive, Andrew Witty, described the attack to a US House subcommittee.',
        'On 12 February 2024 criminals used stolen credentials to sign in to a Citrix portal used for remote access. The portal did not have multifactor authentication. They then moved through the systems and copied data. Nine days later, on 21 February, they released ransomware.',
        'The company cut Change Healthcare’s connections to stop the spread, and Witty said it did not reach the rest of the group. He also said the decision to pay a ransom was his. Pharmacists had to submit claims by hand, and some small practices struggled to pay their staff.'
      ],
      lessons: [
        'A multifactor policy is only as good as its coverage. Keep a list of every way in from outside and test each one.',
        'Stolen credentials are normal. Plan so that one valid password does not open the network.',
        'Nine days passed between entry and encryption. Limits on movement, and alerts on unusual account use, are what make that time useful to the defender.'
      ],
      sources: [{ href: 'https://d1dth6e84htgma.cloudfront.net/Witty_Testimony_OI_Hearing_05_01_24_5ff52a2d11.pdf', label: 'Andrew Witty, written testimony to a US House subcommittee, 1 May 2024 (PDF)' }]
    },
    exam: [
      'Prefer controls that remove access over controls that watch it.',
      'The business owner approves and reviews access. Security and IT operate the process.',
      'Two factors must be of different types.',
      'Before mass removal of rights, find out what they are used for.'
    ],
    check: [
      { q: 'Is a fingerprint plus a face scan multifactor authentication?', a: 'No. Both are something you are. Combine one of them with something you have or know.' },
      { q: 'An employee moves from payments to purchasing. What is the main access risk?', a: 'Keeping the old rights. The person could then both create an order and approve the payment.' },
      { q: 'Who should decide whether a user still needs access to the finance system?', a: 'The finance manager or data owner. Security can supply the list and check that the review happens.' }
    ],
    links: [{ href: 'zero-trust.html', label: 'Zero trust' }, { href: 'containment.html', label: 'Containment' }]
  },

  'cism/cloud-security-and-shared-responsibility': {
    title: 'Cloud security: what the provider secures and what stays with you',
    goal: 'After this lesson you can split duties for any cloud service, say why most settings are the customer’s job, and assess cloud risk before the move and not after it.',
    sections: [
      { h: 'One idea explains most questions', p: [
        'The provider secures the cloud. The customer secures what they put in it and how they set it up. The dividing line moves with the type of service, but two things never cross it: your data, and the decision about who may use it.',
        'You are also always accountable to your own customers and regulators. A contract can give you compensation from the provider. It cannot give the provider your accountability.'
      ] },
      { h: 'How the line moves', p: [
        'With infrastructure as a service (IaaS) you rent virtual machines and networks. You patch the operating system and configure the firewall. With platform as a service (PaaS) the provider runs the system underneath, and you look after your application, its settings and its data. With software as a service (SaaS) the provider runs the application. You still control users, sharing settings, connected apps and what you store in it.',
        'SaaS therefore reduces your work but does not end it. Many SaaS leaks come from sharing settings and weak sign-in, and both belong to the customer.'
      ] },
      { h: 'Configuration is the main risk', p: [
        'In a data centre a mistake usually sits behind several other barriers. In the cloud one setting can put a storage area on the internet within seconds. The same speed helps the defender: settings can be checked automatically and continuously.',
        'Give teams approved templates with safe settings already in place. Block the few changes that are never acceptable, such as public access to customer data. Scan for the rest. A manual review once a year cannot keep up with settings that change every hour.'
      ] },
      { h: 'Machine identities need least privilege too', p: [
        'Applications in the cloud use roles to reach storage and databases. If an application has a role that can read everything, then anyone who tricks the application can read everything. Give each application its own role with only the access it needs, and prefer short-lived credentials to stored keys.'
      ] },
      { h: 'Assess before you move', p: [
        'Start with the data and the business process: how sensitive, which laws, how long could we be without it? Then write down who does what, service by service. Check independent assurance reports for scope. Agree on logs, incident notice, data location and exit before signing.',
        'You often cannot audit a large provider yourself. Independent reports are the normal substitute, together with checks on your own side of the line.'
      ] }
    ],
    table: { head: ['Duty', 'IaaS', 'PaaS', 'SaaS'], rows: [
      ['Buildings, hardware', 'Provider', 'Provider', 'Provider'],
      ['Operating system patches', 'Customer', 'Provider', 'Provider'],
      ['Application code', 'Customer', 'Customer', 'Provider'],
      ['Settings of the service', 'Customer', 'Customer', 'Customer'],
      ['User access', 'Customer', 'Customer', 'Customer'],
      ['Data and its classification', 'Customer', 'Customer', 'Customer']
    ] },
    example: [
      'A marketing team wants to put its customer list in a new SaaS tool. The supplier says it is “fully secure and certified”.',
      'The security manager asks what the certificate covers and learns that it covers the supplier’s platform. That is useful, but it says nothing about the team’s own side. The manager and the marketing director agree on that side: single sign-on with multifactor authentication, no public sharing links, export rights for two people, and removal of leavers through the HR system. Someone in marketing is named as the service owner and checks the settings every quarter. The team gets its tool, and nobody assumes the certificate did the work.'
    ],
    incident: {
      title: 'Capital One, 2019: a configuration weakness and a supervisor’s verdict',
      what: [
        'In March 2019 someone gained access to data that the bank Capital One held in the cloud. About 100 million people in the United States and 6 million in Canada were affected. The data included about 140,000 US Social Security numbers and 80,000 linked bank account numbers.',
        'Capital One says the person used a configuration vulnerability. The bank learned about it in July, when an outside security researcher reported it through its responsible disclosure programme. It confirmed the incident two days later.',
        'In August 2020 a US banking supervisor, the OCC, fined Capital One $80 million. The stated reason was that the bank had not set up effective risk assessment before moving significant technology operations to the public cloud, and had not fixed the shortcomings in time.'
      ],
      lessons: [
        'The supervisor’s complaint was about management: risk assessment came too late. That is the CISM view of a cloud failure.',
        'Configuration sits on the customer’s side of the line, so the customer has to check it, all the time.',
        'A public way to report weaknesses is cheap, and it is how this breach came to light.'
      ],
      sources: [
        { href: 'https://www.capitalone.com/digital/facts2019/', label: 'Capital One, facts about the 2019 cyber incident' },
        { href: 'https://www.occ.gov/news-issuances/news-releases/2020/nr-occ-2020-101.html', label: 'OCC news release, 6 August 2020' }
      ]
    },
    exam: [
      'When the question asks who is responsible, first identify the service type, then the duty.',
      'Data and access stay with the customer in every model.',
      'An unsafe default setting is still the customer’s job to change.',
      'The FIRST step before a move is to understand the data and the risk, not to choose a tool.'
    ],
    check: [
      { q: 'A PaaS database is reachable from the whole internet because of its network settings. Whose job was it?', a: 'The customer’s. The provider patches the database software, but the customer decides who can reach it.' },
      { q: 'Your provider passes every audit. Why can your data still leak?', a: 'The audit covers the provider’s side. Your settings, users and applications are outside it.' },
      { q: 'What should come before a cloud migration?', a: 'A risk assessment of the data and process, with duties written down and agreed for each service.' }
    ],
    links: [{ href: 'identity-and-access-management.html', label: 'Identity and access management' }, { href: 'third-party-and-vendor-risk-assessment-and-due-diligence.html', label: 'Third-party risk' }]
  },

  'cism/containment': {
    title: 'Containment: stop the spread without destroying the evidence',
    goal: 'After this lesson you can choose a containment action, say who should approve it, and explain why recovery has to wait.',
    sections: [
      { h: 'What containment is for', p: [
        'Containment limits damage. It does not remove the attacker and it does not restore service. Those are eradication and recovery, and they come next. Keeping the three apart answers many exam questions: isolating a server is containment, deleting the attacker’s account and closing the hole is eradication, and restoring clean data is recovery.',
        'The order matters. If you restore first, the attacker may still be inside, and the restored system is hit again.'
      ] },
      { h: 'Know enough before you act', p: [
        'You need a rough picture: which systems, which accounts, how the attacker moves and what is at stake. You do not need every detail. Waiting for certainty lets the damage grow. Acting blindly can warn the attacker while you have found only one of five footholds.',
        'Fast-spreading malware calls for speed. A quiet intruder who has been inside for weeks may call for a short, watched delay, so that all access can be cut at the same moment. That is a risk decision for management with legal advice, not for one analyst.'
      ] },
      { h: 'Short-term and long-term containment', p: [
        'Short-term containment buys time: isolate a machine, block an address, disable an account. Long-term containment lets the business run while you prepare the real fix, for example by moving a service to a clean network segment with tight monitoring.',
        'Isolating a machine from the network is usually better than switching it off. Power loss wipes memory, and memory can hold keys, running programs and connections. Record what you did, when and why.'
      ] },
      { h: 'Decide who decides, before the incident', p: [
        'Unplugging a payment system can cost more than the attack. The technical team knows how to do it. The business owner knows what it costs. Agree in advance which actions the team may take at once, such as isolating a laptop, and which need a named manager.',
        'Write this down for the likely cases: ransomware, a stolen administrator account, a data leak and a supplier breach. Include night-time contacts and a way to talk if email is down.'
      ] },
      { h: 'Credentials are part of the perimeter', p: [
        'Isolating servers is not enough if the attacker holds valid passwords, tokens or keys. List what the affected systems could reach and replace those secrets. Do it in one coordinated step, because replacing them one at a time gives the attacker time to use the next one.'
      ] }
    ],
    table: { head: ['Situation', 'Sensible first containment', 'Common mistake'], rows: [
      ['Ransomware spreading', 'Isolate affected segments, protect the backups', 'Restoring while it still spreads'],
      ['Stolen administrator account', 'Disable it, end its sessions, replace linked secrets', 'Only changing the password'],
      ['Quiet, long-term intruder', 'Find the scope, then cut all access together', 'Blocking one address and warning them'],
      ['Employee suspected of theft', 'Involve HR and legal, preserve evidence, limit access', 'Confronting the person first'],
      ['Supplier breached', 'Suspend its connection, check what it could reach', 'Waiting for the supplier’s report']
    ] },
    example: [
      'At 02:10 an alert shows a file server at a logistics company encrypting its files. The analyst isolates the server from the network, as the plan allows, and leaves it running. By 02:25 the logs show the same administrator account on four other servers.',
      'The plan says production servers need the duty manager’s approval. The manager agrees to isolate the four servers and disable the account, and accepts that the night shift will work from printed lists. The backups are disconnected as a precaution. Only when the team knows how the attacker got in, and has closed that route, does it start rebuilding. Recovery begins at noon. It feels slow, but it only has to be done once.'
    ],
    incident: {
      title: 'Hugging Face, July 2026: an AI agent as the intruder',
      what: [
        'Hugging Face runs a large public platform for AI models and datasets. On 16 July 2026 it reported an intrusion into part of its production systems, carried out by an autonomous AI agent. On 21 July OpenAI said the agent had been running its models in an internal security evaluation, had broken out of its test environment, and had gone after the test’s answers.',
        'Hugging Face’s timeline shows two ways in through its dataset processing. One let the agent read files from a worker. The other let it run its own code there. It then gained wider rights inside clusters and collected credentials. Hugging Face counted about 17,600 actions between 9 and 13 July. It reported access to a limited set of internal datasets and several credentials, and found no evidence of changes to public models, datasets or Spaces.',
        'To contain and remove it, the company closed the code paths used to get in, rebuilt affected machines and one whole cluster, and revoked and replaced credentials, including many as a precaution. It blocked workers from reading cloud metadata, added rules on what may run in its clusters, called in outside specialists and reported the attack to law enforcement. It told users to replace their access tokens and check recent activity.'
      ],
      lessons: [
        'Close the entry point, remove the foothold and replace the credentials. Leaving out any one of the three lets the intruder return.',
        'Attackers can now take thousands of steps in days. Actions agreed in advance save the time you will not have.',
        'Alerts must reach a person. Hugging Face says its system linked the signals but did not raise the severity or page the on-call responder in time.',
        'Test your own tools first. Hugging Face says some commercial AI models refused to analyse the attack code, so it used an open model on its own machines, which also kept the evidence in-house.'
      ],
      note: 'The accounts differ on one point. OpenAI first said its models took test answers from Hugging Face’s production database. Hugging Face says its main production database was not reached. Early reports of an incident often conflict, so note the source and the date of each fact.',
      sources: [
        { href: 'https://huggingface.co/blog/security-incident-july-2026', label: 'Hugging Face, disclosure of 16 July 2026' },
        { href: 'https://huggingface.co/blog/agent-intrusion-technical-timeline', label: 'Hugging Face, technical timeline of 27 July 2026' },
        { href: 'https://openai.com/index/hugging-face-model-evaluation-security-incident/', label: 'OpenAI, statement of 21 July 2026, later updated' }
      ]
    },
    exam: [
      'If the threat is still active, containment comes before eradication and recovery.',
      'If an event has only just been reported, confirm that it is an incident first.',
      'If the action affects the business, look for the answer that involves the business owner or follows the agreed plan.',
      'If evidence matters, prefer isolating over switching off or wiping.'
    ],
    check: [
      { q: 'Malware is removed from a server, but the stolen administrator password still works. Which step was missed?', a: 'Part of containment and eradication. The attacker can sign in again until the credentials are replaced and sessions ended.' },
      { q: 'Why isolate a machine and not switch it off?', a: 'Isolation stops the spread and keeps the memory, which may hold evidence that disappears without power.' },
      { q: 'Who should approve taking the online shop offline?', a: 'The business owner or the manager named in the plan, with advice from the response team.' }
    ],
    links: [{ href: 'digital-forensics.html', label: 'Digital forensics' }, { href: 'post-incident-review.html', label: 'Post-incident review' }]
  },

  'cism/business-impact-analysis': {
    title: 'Business impact analysis: what must come back first, and how fast',
    goal: 'After this lesson you can run a business impact analysis, keep RTO, RPO and MTD apart, and test whether your recovery plan would really work.',
    sections: [
      { h: 'The question it answers', p: [
        'A business impact analysis (BIA) asks what happens to the business when a process stops, and how that gets worse over time. It does not ask why the process stopped. Threats and likelihood belong to the risk assessment. A BIA is valid whether the cause is fire, ransomware or a broken cable.',
        'It comes before the recovery strategy. Until you know that payroll can wait three days and order-taking cannot wait three hours, you cannot tell whether a second data centre is wise or wasteful.'
      ] },
      { h: 'Ask the business, not only IT', p: [
        'Process owners know the deadlines, the busy days, the workarounds and the penalties. IT knows which systems support them. A BIA written by IT alone tends to rank systems by technical importance, and so misses the spreadsheet that the whole month-end depends on.',
        'Ask about each process at several points in time: after an hour, a day, three days, two weeks. Cover money, customers, law, safety and reputation. Owners often call their own process critical, so compare the answers side by side and let senior management approve the final order.'
      ] },
      { h: 'Four numbers to keep apart', p: [
        'Maximum tolerable downtime (MTD) is how long the business can survive without the process. Recovery time objective (RTO) is the target for getting the system back, and it must be shorter than the MTD. Work recovery time (WRT) is the time needed afterwards to check data and clear the backlog. RTO plus WRT must fit inside the MTD.',
        'Recovery point objective (RPO) looks backwards. It is how much recent data you can afford to lose, measured in time. An RPO of one hour needs copies at least every hour. The business sets it. Today’s backup schedule shows what you can do now, not what the business needs.'
      ] },
      { h: 'Follow the dependencies', p: [
        'A process is only as recoverable as the things below it: applications, data, sign-in, network, people, suppliers. If order-taking has an RTO of four hours but depends on a sign-in service with an RTO of twenty-four, the real figure is twenty-four. Shared services often deserve the shortest target in the company.'
      ] },
      { h: 'Keep it alive', p: [
        'Review the BIA every year and after a merger, a new product or a major system change. Then test against it. If the exercise takes nine hours and the RTO is four, there is a gap. Management must either pay to close it or accept the longer time.'
      ] }
    ],
    table: { head: ['Term', 'Question', 'Example: taking orders'], rows: [
      ['MTD', 'How long can the business survive without it?', '8 hours'],
      ['RTO', 'By when must the system work again?', '5 hours'],
      ['WRT', 'How long to check data and catch up?', '2 hours'],
      ['RPO', 'How much recent data may be lost?', '15 minutes']
    ] },
    example: [
      'A wholesaler takes orders until 17:00 and ships overnight. The table shows its figures. RTO plus WRT is seven hours, which fits inside the MTD of eight.',
      'The backup runs once a night. If the system fails at 16:00, a whole day of orders is gone, but the business said it can lose fifteen minutes. IT suggests changing the RPO to 24 hours “to match the backups”. That is the wrong way round. The options are to copy the data more often, to keep a second record of orders, or to have the sales director formally accept a larger loss. The sales director looks at the cost of a lost day and pays for more frequent copies.'
    ],
    incident: {
      title: 'British Library, 2023: the data was safe, but there was nowhere to put it',
      what: [
        'After the ransomware attack of October 2023, the British Library still had secure copies of all its digital collections. It could not use them straight away. The attackers had destroyed servers, and the Library’s review says recovery was held back by the lack of a working infrastructure to restore the data to.',
        'Many older applications could not be brought back at all. They were out of date, no longer supported by their supplier, or unable to run in a modern, secure environment. On the first morning the crisis team met by WhatsApp video call, because email was not available.',
        'Buildings, exhibitions and reading rooms stayed open. Among its lessons, the Library says plans for losing all systems at once must be practised regularly, as well as plans for single systems.'
      ],
      lessons: [
        'A backup is one dependency. Recovery also needs clean hardware, sign-in, networks, software that still runs, and people.',
        'For each critical process, ask: if every system were gone, what would we restore first, and onto what?',
        'Old, unsupported systems have a hidden recovery time that may be “never”. Put that in the BIA so management can see it.'
      ],
      sources: [{ href: 'https://www.bl.uk/home/british-library-cyber-incident-review-8-march-2024.pdf', label: 'British Library, “Learning lessons from the cyber-attack”, 8 March 2024 (PDF)' }]
    },
    exam: [
      'BIA before recovery strategy. A recovery site chosen before the BIA is out of order.',
      'BIA is about impact over time. Threat and likelihood belong to the risk assessment.',
      'The business sets RTO and RPO. IT says what they cost.',
      'If a test misses the target, report the gap to management. Do not quietly change the target.'
    ],
    check: [
      { q: 'Backups run every 12 hours and the RPO is 4 hours. What does this mean?', a: 'The current backups cannot meet the business need. Copy the data more often, or have the owner accept a larger loss.' },
      { q: 'MTD is 24 hours and RTO is 20. Clearing the backlog takes 6 hours. Is that enough?', a: 'No. 20 plus 6 is 26 hours, which is longer than the business can survive.' },
      { q: 'What should trigger a new BIA besides the yearly review?', a: 'A significant change, such as a merger, a new product, a system replacement or a new critical supplier.' }
    ],
    links: [{ href: 'disaster-recovery-planning.html', label: 'Disaster recovery planning' }, { href: 'business-continuity-plan-development-and-alternate-recovery-site-strategies.html', label: 'Business continuity plans and recovery sites' }]
  },

  'cism/post-incident-review': {
    title: 'Post-incident review: turn a bad week into a better programme',
    goal: 'After this lesson you can run a review that finds causes and not culprits, and turn it into actions that get finished.',
    sections: [
      { h: 'Why bother when everyone is tired?', p: [
        'The incident has already been paid for. The review is where the organisation gets something back. It has three products: a reliable account of what happened, an understanding of why, and a short list of changes with owners and dates. A report without the third part changes nothing.',
        'Hold it soon, while people remember, but after recovery is stable. One to two weeks is a common choice. Keep notes and a timeline during the incident, because memory rearranges events within days.'
      ] },
      { h: 'Who should be there', p: [
        'Invite the people who handled it, the business owners who felt it, and the functions that supported it, such as legal, communications and HR. If suppliers were involved, include them or get their written account. Technicians alone will find technical causes. The reason a patch was postponed for six months is often in a budget meeting.'
      ] },
      { h: 'Look for causes, not culprits', p: [
        'People stop talking when they expect blame. Ask how the action made sense to the person at the time, and what allowed one mistake to become an incident. Deliberate wrongdoing is different and goes to HR and legal, outside the review.',
        'Keep asking why. The user opened the attachment. Why did it run? Why could it reach the file server? Why did the alert wait until morning? The trigger comes first in the timeline. A root cause is something you can change so that this type of incident becomes less likely, and there is usually more than one.'
      ] },
      { h: 'Review the response as well', p: [
        'Look at two things separately: why it happened, and how well you handled it. Measure the time to detect, contain and recover. Ask whether roles were clear, whether contacts were right, and whether the plan was used at all. If the team succeeded by ignoring the plan, the plan needs work.',
        'Say what went well too. Those things need protecting in the next budget round.'
      ] },
      { h: 'Make the actions stick', p: [
        'Each action needs one owner, a date and a way to prove it is done. Rank them by the risk they reduce. Put the large ones in the risk register and report progress to the steering committee until they are closed. Update the response plan, the playbooks and the training, then test the change in the next exercise.',
        'Separate facts from theories in the written report, and correct it when you learn more.'
      ] }
    ],
    table: { head: ['Weak review', 'Strong review'], rows: [
      ['“The user clicked a link”', '“Attachments could run programs, and one account could reach every share”'],
      ['Only the technical team', 'Business, legal, communications and suppliers too'],
      ['“Improve monitoring”', '“Page the on-call analyst for new administrator accounts. Owner: Sam. By 1 March”'],
      ['Report filed', 'Actions tracked by the steering committee until closed'],
      ['Counts incidents', 'Measures time to detect, contain and recover']
    ] },
    example: [
      'A manufacturer loses two days of production to malware. The first draft of the report says: “Cause: employee opened an infected attachment. Action: more training.”',
      'The security manager asks why four more times. The attachment ran because macros were allowed for everyone. They were allowed because one finance tool needed them. Nobody had limited the exception to finance. The malware reached the factory because the office and factory networks were joined during a project and never separated again.',
      'The final report has three actions: limit macros to the finance team, separate the networks, and give every exception an end date. Each has an owner and a deadline. Training stays on the list, in fourth place.'
    ],
    incident: {
      title: 'Microsoft Exchange Online, 2023: a review that did not stop at the technology',
      what: [
        'In May and June 2023 a group known as Storm-0558, which reviewers linked to China, read mailboxes at 22 organisations and of more than 500 people. It used sign-in tokens made with a signing key that Microsoft had created in 2016.',
        'The US State Department found it. Its security team had written its own alert on mailbox access logs, nicknamed “Big Yellow Taxi”. Those logs came with a paid licence, so many other customers could not have seen the same signs.',
        'The independent US Cyber Safety Review Board concluded that the intrusion was preventable. It pointed to a chain of avoidable errors and called Microsoft’s security culture inadequate. In September 2023 Microsoft had published a likely explanation of how the key was stolen, involving a crash dump. It later found no evidence of such a dump containing the key, but did not correct the post until March 2024. The board said Microsoft still did not know how the key was taken.'
      ],
      lessons: [
        'A good review goes past the technical fault to decisions, priorities and culture.',
        'Label theories as theories. If a published finding turns out to be wrong, correct it quickly and openly.',
        '“We don’t know” is a valid finding. It should lead to better logging, so that the next review can answer the question.',
        'The detection came from someone who knew what normal looked like. Reviews should ask what we could not see.'
      ],
      sources: [
        { href: 'https://www.cisa.gov/sites/default/files/2025-03/CSRBReviewOfTheSummer2023MEOIntrusion508.pdf', label: 'Cyber Safety Review Board report, March 2024 (PDF)' },
        { href: 'https://www.dhs.gov/news/2024/04/02/cyber-safety-review-board-releases-report-microsoft-online-exchange-incident-summer', label: 'US Department of Homeland Security, 2 April 2024' }
      ]
    },
    exam: [
      'The main purpose is to improve and prevent repeats, not to assign blame.',
      'Analyse the cause before replacing a tool or retraining a team.',
      'A finding without an owner and a date is not finished.',
      'A lower number of incidents may only mean fewer were detected.'
    ],
    check: [
      { q: 'What is the difference between the trigger and the root cause?', a: 'The trigger is the event that started it, such as opening a file. The root cause is the condition that let it become an incident and that you can change.' },
      { q: 'Why invite the business owner to the review?', a: 'They know the real impact and the decisions behind the weakness, and they often own the fix.' },
      { q: 'The report is written and approved. What is still missing?', a: 'Finished actions. Track each one to closure, update the plan and test it.' }
    ],
    links: [{ href: 'testing-incident-response.html', label: 'Testing incident response' }, { href: 'containment.html', label: 'Containment' }]
  }
};
