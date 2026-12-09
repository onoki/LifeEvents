import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { useKPICalculations } from '../../hooks/use-kpi-calculations';
import { usePrivacyMode } from '../../hooks/use-privacy-mode';
import { formatPercentage } from '../../utils/financial-utils';
import { countWorkdays, parseLocalCalendarDate } from '../../utils/date-utils';
import { PRIVACY_DATE_MASK, PRIVACY_RATE_MASK, PRIVACY_VALUE_MASK } from '../../utils/privacy-utils';
import type { Config } from '../../types';

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const MS_PER_MONTH = MS_PER_DAY * 30.44;
const OVERALL_SAVINGS_START = new Date(2023, 1, 6);
const FOCUSED_SAVINGS_START = new Date('2026-09-14T00:00:00');

const getProgress = (date: Date, start: Date, end: Date | null): number | null => {
  if (!end || Number.isNaN(end.getTime()) || end <= start) return null;
  const elapsedTime = date.getTime() - start.getTime();
  const totalTime = end.getTime() - start.getTime();
  return Math.min(100, Math.max(0, (elapsedTime / totalTime) * 100));
};

const formatDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatTimeRemaining = (currentTime: Date, targetDate: Date): string => {
  if (currentTime >= targetDate) {
    return '0 d';
  }

  const diffMs = targetDate.getTime() - currentTime.getTime();
  const diffMonths = Math.floor(diffMs / MS_PER_MONTH);
  const diffDays = Math.floor((diffMs % MS_PER_MONTH) / MS_PER_DAY);

  let result = '';
  if (diffMonths > 0) result += `${diffMonths} m `;
  if (diffDays > 0) result += `${diffDays} d`;
  return result.trim() || '0 d';
};

interface FocusedSavingsCardProps {
  config: Config;
}

/**
 * Focused Savings Card Component
 * Displays focused savings progress and time remaining until the target date
 */
export function FocusedSavingsCard({ config }: FocusedSavingsCardProps): React.JSX.Element {
  const { currentTime } = useKPICalculations();
  const { isPrivacyMode } = usePrivacyMode();
  const plannedUntil = config.planned_monthly_contributions_until;
  const targetDate = plannedUntil ? parseLocalCalendarDate(plannedUntil) : null;
  const hasTargetDate = Boolean(targetDate && !Number.isNaN(targetDate.getTime()));
  const focusedSavingsStart = FOCUSED_SAVINGS_START;
  const isBeforeStart = currentTime.getTime() < focusedSavingsStart.getTime();
  const overallProgress = getProgress(currentTime, OVERALL_SAVINGS_START, targetDate);
  const focusedProgress = getProgress(currentTime, focusedSavingsStart, targetDate);
  const phaseStart = focusedProgress === null
    ? null
    : getProgress(focusedSavingsStart, OVERALL_SAVINGS_START, targetDate);
  const fillWidth = overallProgress ?? 0;
  const overallShareOfFill = fillWidth > 0 && phaseStart !== null
    ? Math.min(100, phaseStart / fillWidth * 100)
    : 100;
  const progressLabel = (progress: number | null): string => {
    if (isPrivacyMode) return PRIVACY_RATE_MASK;
    return progress === null ? '—' : formatPercentage(progress, 2);
  };
  const timeRemaining = React.useMemo(() => {
    if (!hasTargetDate || !targetDate) return 'Not set';
    if (isBeforeStart) {
      const daysToStart = Math.ceil((focusedSavingsStart.getTime() - currentTime.getTime()) / MS_PER_DAY);
      return `-${daysToStart} d`;
    }
    return formatTimeRemaining(currentTime, targetDate);
  }, [currentTime, focusedSavingsStart, hasTargetDate, isBeforeStart, targetDate]);
  const workdaysRemaining = hasTargetDate && targetDate
    ? (isBeforeStart ? -countWorkdays(currentTime, focusedSavingsStart) : countWorkdays(currentTime, targetDate))
    : 0;
  const dateLabel = (date: Date): string => isPrivacyMode ? PRIVACY_DATE_MASK : formatDate(date);
  const endLabel = hasTargetDate && plannedUntil ? plannedUntil.split('T')[0] : 'Not set';

  return (
    <Card className="border-gray-600">
      <CardContent className="pt-5 pb-5 px-2 sm:px-5 flex flex-col h-full">
        <div className="flex flex-wrap justify-between items-center gap-2 flex-grow">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 text-gray-600 flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <path d="M8 14s1.5 2 4 2 4-2 4-2"/>
                <line x1="9" y1="9" x2="9.01" y2="9"/>
                <line x1="15" y1="9" x2="15.01" y2="9"/>
              </svg>
            </div>
            <div>
              <div className="text-2xl font-bold">
                {isPrivacyMode ? PRIVACY_VALUE_MASK : timeRemaining}
              </div>
              <div className="text-base font-medium text-gray-500">
                {isPrivacyMode
                  ? `${PRIVACY_VALUE_MASK} workdays`
                  : `${workdaysRemaining.toLocaleString('en-US').replace(/,/g, ' ')} workdays`}
              </div>
            </div>
          </div>
          <div className="ml-auto text-right text-xs font-semibold tabular-nums sm:text-sm">
            <div className="text-sky-300">Overall {progressLabel(overallProgress)}</div>
            <div className="text-emerald-300">Focused {progressLabel(focusedProgress)}</div>
          </div>
        </div>
        <div className="mt-auto pt-2">
          <div
            data-testid="focused-savings-progress-track"
            className="relative w-full bg-gray-600 rounded-lg h-7 overflow-hidden"
            aria-hidden="true"
          >
            {!isPrivacyMode && (
              <>
                <div
                  data-testid="focused-savings-progress-fill"
                  className="flex h-full overflow-hidden"
                  style={{ width: `${fillWidth}%`, borderRadius: 'inherit' }}
                >
                  <div className="h-full shrink-0 bg-sky-300" style={{ width: `${overallShareOfFill}%` }} />
                  <div className="h-full flex-1 bg-emerald-300" />
                </div>
                {phaseStart !== null && (
                  <div
                    data-testid="focused-savings-phase-marker"
                    className="pointer-events-none absolute inset-y-0 w-px bg-background"
                    style={{ left: `${phaseStart}%` }}
                  />
                )}
              </>
            )}
          </div>
          <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground mt-2 mb-1">
            <span className="text-sky-300">{dateLabel(OVERALL_SAVINGS_START)}</span>
            <span className="text-emerald-300">{dateLabel(focusedSavingsStart)}</span>
            <span>{isPrivacyMode ? PRIVACY_DATE_MASK : endLabel}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
