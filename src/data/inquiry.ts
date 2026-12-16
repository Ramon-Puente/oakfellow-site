/*
 * Choices offered on the inquiry form. The Phase 4 form handler validates
 * submissions against these same lists, so values must stay stable once live.
 */

export const budgetOptions = [
  { value: 'under-500', label: 'Under $500' },
  { value: '500-1000', label: '$500–$1,000' },
  { value: '1000-2500', label: '$1,000–$2,500' },
  { value: '2500-5000', label: '$2,500–$5,000' },
  { value: 'over-5000', label: 'More than $5,000' },
  { value: 'not-sure', label: 'Not sure yet' },
];

export const timeframeOptions = [
  { value: 'asap', label: 'As soon as possible' },
  { value: '2-weeks', label: 'Within 2 weeks' },
  { value: '1-month', label: 'Within a month' },
  { value: '1-3-months', label: 'In 1–3 months' },
  { value: 'flexible', label: 'Flexible' },
];

export const contactMethodOptions = [
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
];

/** Appended to the service list on the form. */
export const otherServiceOptions = [
  { value: 'not-sure', label: 'Not sure yet' },
  { value: 'other', label: 'Something else' },
];
