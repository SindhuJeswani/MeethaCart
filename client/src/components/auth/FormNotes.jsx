import React from 'react';
import { AlertCircle } from 'lucide-react';

export const labelClass = 'block text-[11px] font-bold uppercase tracking-wider text-bakery-700/90 mb-2';

export const inputClass = (hasError, extra = '') =>
  `input-bakery ${extra} ${hasError ? '!border-rose-500' : ''}`;

/** The message below a field that needs attention. */
export const FieldError = ({ id, message }) =>
  message ? (
    <p id={id} role="alert" className="mt-1.5 text-xs text-rose-600 font-medium flex items-center gap-1">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  ) : null;

/** The message above a form. */
export const FormAlert = ({ message }) =>
  message ? (
    <div
      role="alert"
      className="mb-5 p-3.5 rounded-xl bg-rose-50/90 border border-rose-200/80 text-rose-800 text-xs sm:text-sm flex items-start gap-2.5 shadow-xs"
    >
      <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
      <span className="font-medium leading-relaxed">{message}</span>
    </div>
  ) : null;
