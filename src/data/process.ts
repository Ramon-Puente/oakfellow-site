/** The standard engagement process, shown on the homepage and /our-process/. */
export const engagementProcess = [
  {
    title: 'Tell us about the problem',
    description:
      'Describe what is broken, slow or missing in plain language. No preparation or documents are needed at this stage.',
  },
  {
    title: 'Agree scope and a fixed price',
    description:
      'We review the situation, confirm what is in and out of scope, and send a written proposal with a fixed price.',
  },
  {
    title: 'Focused delivery',
    description:
      'We do the work, update you at agreed checkpoints and ask only for the access and information the project needs.',
  },
  {
    title: 'Handover you can maintain',
    description:
      'You receive the finished deliverable, a walkthrough and plain-language documentation so your team can run it.',
  },
];

/** What happens within each step, shown on /our-process/. Same order as engagementProcess. */
export const engagementDetails = [
  [
    'Use the quote form or email us. A few sentences about the problem is enough.',
    'No documents or preparation are needed, and please do not send passwords, bank details or financial files at this stage.',
  ],
  [
    'We may ask a few questions, arrange a short call or look at a sample with sensitive details removed.',
    'The written proposal lists what is in scope and what is not, the deliverables, what we need from you, the delivery date and the fixed price.',
    'Quotes are free, and nothing starts until you accept the proposal.',
  ],
  [
    'Access to your systems is granted through their own user invitations, with no shared passwords.',
    'Questions are gathered into batches so the project takes as little of your time as possible.',
    'If something comes up that would change the scope, we stop and agree it with you in writing before doing extra work.',
  ],
  [
    'A walkthrough of the finished work, live or recorded.',
    'Plain-language documentation so your team can run and maintain it.',
    'A short note of anything left open, and a reminder to remove our access.',
  ],
];

/** What to include, and what not to send, in a first inquiry. */
export const inquiryGuidance = {
  include: [
    'What is not working, in your own words',
    'Which systems or files are involved, such as QuickBooks, Excel or your sales platform',
    'Roughly how large the problem is, for example how many months behind or how many reports',
    'When you need it done',
  ],
  exclude: [
    'Passwords or login details',
    'Bank account or card numbers',
    'Financial statements, exports or other files',
    'Personal information about your employees or customers',
  ],
};

/** How client information is handled. Shown on service pages, /our-process/ and /contact/. */
export const confidentiality = [
  'We never ask for passwords. Access to accounting and other systems is granted through each system’s own user invitations, with the least access the project needs.',
  'Financial files are shared through a secure method agreed when the project starts, never through the website.',
  'Sample or anonymized data is welcome wherever it is enough to do the work.',
  'At handover we remind you to remove our access, and you can do so at any time.',
];

export const principles = [
  {
    title: 'A fixed price, agreed in writing',
    description: 'You will know the scope, the deliverables and the price before any work begins.',
  },
  {
    title: 'Built for the people who use it',
    description: 'Clear, documented files and reports your team can understand and maintain. No black boxes.',
  },
  {
    title: 'Confidential by default',
    description:
      'We request only the access a project needs, and never ask for passwords or financial files through this website.',
  },
];
