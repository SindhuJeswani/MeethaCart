// One date style for the whole site, for example "24 Dec 2026" and "24 Dec 2026, 5:30 pm"
const DAY = { day: 'numeric', month: 'short', year: 'numeric' };
const TIME = { hour: 'numeric', minute: '2-digit', hour12: true };

const show = (value, options) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-PK', options);
};

export const shortDate = (value) => show(value, DAY);

export const dateAndTime = (value) => show(value, { ...DAY, ...TIME });
