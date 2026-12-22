// Days are plain 'YYYY-MM-DD' strings. Reading them as UTC keeps every device on the same date.
const MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
const WEEKDAYS = ['კვირა', 'ორშაბათი', 'სამშაბათი', 'ოთხშაბათი', 'ხუთშაბათი', 'პარასკევი', 'შაბათი'];
export const SHORT_DAYS = ['ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ'];

export const addDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const monday = day => addDays(day, -((new Date(day).getUTCDay() + 6) % 7));
export const dateNumber = day => +day.slice(8);
export const month = day => MONTHS[+day.slice(5, 7) - 1];
export const dayMonth = day => `${dateNumber(day)} ${month(day)}`;
export const weekday = day => WEEKDAYS[new Date(day).getUTCDay()];
export const fullDay = day => `${weekday(day)}, ${dayMonth(day)}`;
export const length = min => [Math.floor(min / 60) && `${Math.floor(min / 60)} სთ`, min % 60 && `${min % 60} წთ`].filter(Boolean).join(' ');
