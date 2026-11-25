import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);
dayjs.extend(timezone);

export const APP_TZ = 'Asia/Colombo';
export const DATE_FORMAT = 'DD/MM/YYYY';
export const DATETIME_FORMAT = 'DD/MM/YYYY HH:mm';

export function formatDate(value: string | Date | null | undefined): string {
  return value ? dayjs(value).tz(APP_TZ).format(DATE_FORMAT) : '';
}

export function formatDateTime(value: string | Date | null | undefined): string {
  return value ? dayjs(value).tz(APP_TZ).format(DATETIME_FORMAT) : '';
}

export { dayjs };
