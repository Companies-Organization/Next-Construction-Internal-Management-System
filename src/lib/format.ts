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

const STORED_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A value that is exactly a stored date shows as DD/MM/YYYY; anything else stays as it is.
 * A calendar date, so no time zone is applied.
 */
export const formatDateValue = (value: string): string => value.replace(STORED_DATE, '$3/$2/$1');

export { dayjs };
