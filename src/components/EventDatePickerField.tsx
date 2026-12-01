import React, { useMemo } from 'react';
import { Calendar } from 'lucide-react';
import { analyzeEventDateInput, formatIsoDateWithWeekday } from '../lib/zephyrLogic';

interface EventDatePickerFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (nextDate: string) => void;
  placeholder?: string;
  required?: boolean;
}

export const EventDatePickerField: React.FC<EventDatePickerFieldProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder = 'e.g. Thursday, 24 December 2026',
  required = true,
}) => {
  const parsed = useMemo(() => analyzeEventDateInput(value), [value]);

  const handleCalendarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = formatIsoDateWithWeekday(e.target.value);
    if (picked) {
      onChange(picked.formattedDate);
    }
  };

  const handleBlur = () => {
    if (parsed && !parsed.typedWeekday) {
      onChange(parsed.formattedDate);
    }
  };

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-[#364940]">
        {label}
      </label>

      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <input
          id={id}
          type="text"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2.5 text-base text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
        />

        <label
          htmlFor={`${id}-calendar`}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D4E2D9] bg-[#EFF7F2] px-3 py-2 text-sm font-semibold text-[#2E5243] transition-colors hover:border-[#4A7C66] hover:bg-[#E4F0E9]"
        >
          <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="sr-only">Pick date from calendar</span>
          <input
            id={`${id}-calendar`}
            type="date"
            aria-label={`Calendar picker for ${label}`}
            value={parsed?.isoDate || ''}
            onChange={handleCalendarChange}
            className="cursor-pointer bg-transparent text-sm font-medium text-[#22322B] focus:outline-none"
          />
        </label>
      </div>

      {parsed && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-sm text-[#55685F]">
          <span>
            Detected day:{' '}
            <strong className="font-semibold text-[#2E5243]">{parsed.weekday}</strong>
            {!parsed.weekdayMatches && parsed.typedWeekday && (
              <span className="ml-1.5 text-[#A05B35]">
                (Calendar shows {parsed.weekday}, not {parsed.typedWeekday})
              </span>
            )}
          </span>

          {value.trim() !== parsed.formattedDate && (
            <button
              type="button"
              onClick={() => onChange(parsed.formattedDate)}
              className="text-sm font-semibold text-[#9C5C38] underline hover:text-[#7D4728]"
            >
              Use {parsed.formattedDate}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
