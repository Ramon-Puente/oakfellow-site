import { business } from '@/config/settings';

/** One sentence describing where and how Oakfellow works, built only from configured facts. */
export function serviceAreaLine(): string {
  const { region, remoteDelivery, inPersonMeetings } = business.serviceArea;
  const inPerson = inPersonMeetings === 'yes';
  if (inPerson && remoteDelivery) return `Working with businesses across ${region}, in person or remotely.`;
  if (inPerson) return `Working with businesses across ${region}, in person.`;
  if (remoteDelivery) return `Serving businesses in ${region}, with remote delivery available.`;
  return `Serving businesses in ${region}.`;
}

/** "We reply within one business day." — empty when no response time is configured. */
export function responseTimeLine(): string {
  return business.responseTime ? `We reply within ${business.responseTime}.` : '';
}
