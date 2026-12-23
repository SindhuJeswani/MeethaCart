/** 03XXXXXXXXX, +923XXXXXXXXX or 10-13 digits; spaces and dashes are ignored. */
export const isValidPhone = (value) =>
  /^(03\d{9}|\+923\d{9}|\d{10,13})$/.test(String(value).replace(/[\s-]/g, ''));
