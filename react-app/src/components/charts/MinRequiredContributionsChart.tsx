import React from 'react';
import { Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, ReferenceDot, ReferenceLine, Label } from 'recharts';
import type { MinRequiredContributionsChartProps } from '../../types';
import {
  calculateRawSavingsTargets,
  calculateRequiredMonthlyContributionForDatesRaw,
  formatCurrency,
  getAnnualGrowthRateForDate,
  isDateAfterMonth,
  isDateInOrBeforeMonth
} from '../../utils/financial-utils';
import { parseNumeric } from '../../utils/number-utils';
import {
  formatPrivacyAwareDateTick,
  PRIVACY_DATE_MASK,
  PRIVACY_RATE_MASK,
  PRIVACY_VALUE_MASK,
  maskNumericText,
} from '../../utils/privacy-utils';
import { parseLocalCalendarDate } from '../../utils/date-utils';
import { usePrivacyMode } from '../../hooks/use-privacy-mode';
import { APP_CONFIG } from '../../config/app-config';
import { ChartLegend } from './ChartLegend';
import type { LegendItem } from './ChartLegend';

type ScenarioKind = 'monthly-delta' | 'lump-sum' | 'pause' | 'loan-repay';

interface ScenarioDefinition {
  id: string;
  label: string;
  shortLabel: string;
  kind: ScenarioKind;
  color: string;
  delta?: number;
  amount?: number;
  months?: number;
}

interface ScenarioResult {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
  x: string;
  y: number;
}

const MONTHLY_MINIMUM_REDUCTION = 10;

const CONTRIBUTION_SCENARIOS: ScenarioDefinition[] = [
  { id: 'monthly-minus-500', label: '-500 €/month vs planned', shortLabel: '-500', kind: 'monthly-delta', delta: -500, color: '#ef4444' },
  { id: 'monthly-minus-250', label: '-250 €/month vs planned', shortLabel: '-250', kind: 'monthly-delta', delta: -250, color: '#f97316' },
  { id: 'monthly-planned', label: 'Planned monthly contribution', shortLabel: 'Plan', kind: 'monthly-delta', delta: 0, color: '#06b6d4' },
  { id: 'monthly-plus-250', label: '+250 €/month vs planned', shortLabel: '+250', kind: 'monthly-delta', delta: 250, color: '#10b981' },
  { id: 'monthly-plus-500', label: '+500 €/month vs planned', shortLabel: '+500', kind: 'monthly-delta', delta: 500, color: '#22c55e' },
  { id: 'lump-10000', label: '+10 000 € lump sum now', shortLabel: '+10k', kind: 'lump-sum', amount: 10000, color: '#f59e0b' },
  { id: 'lump-5000', label: '+5 000 € lump sum now', shortLabel: '+5k', kind: 'lump-sum', amount: 5000, color: '#fbbf24' },
  { id: 'lump-1000', label: '+1 000 € lump sum now', shortLabel: '+1k', kind: 'lump-sum', amount: 1000, color: '#eab308' },
  { id: 'loan-10000', label: 'Loan 10 000 € (invest next month, repay with planned)', shortLabel: 'Loan 10k', kind: 'loan-repay', amount: 10000, color: '#0ea5e9' },
  { id: 'loan-5000', label: 'Loan 5 000 € (invest next month, repay with planned)', shortLabel: 'Loan 5k', kind: 'loan-repay', amount: 5000, color: '#38bdf8' },
  { id: 'loan-1000', label: 'Loan 1 000 € (invest next month, repay with planned)', shortLabel: 'Loan 1k', kind: 'loan-repay', amount: 1000, color: '#7dd3fc' },
  { id: 'pause-1', label: 'Pause contributions for 1 month', shortLabel: 'Pause 1m', kind: 'pause', months: 1, color: '#6b7280' },
  { id: 'pause-3', label: 'Pause contributions for 3 months', shortLabel: 'Pause 3m', kind: 'pause', months: 3, color: '#9ca3af' },
  { id: 'pause-6', label: 'Pause contributions for 6 months', shortLabel: 'Pause 6m', kind: 'pause', months: 6, color: '#d1d5db' }
];

const isSameMonth = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

const findDateLabelForMonth = (
  data: Array<{ investment_date: Date; dateFormatted: string }>,
  target: Date
): string | null => {
  const exact = data.find((item) => isSameMonth(item.investment_date, target));
  return exact ? exact.dateFormatted : null;
};

const clampMin = (value: number, min: number) => (value < min ? min : value);
const formatCurrencyPerMonth = (value: number): string => {
  const base = formatCurrency(value);
  return base.includes(' €') ? base.replace(' €', ' €/m') : `${base} €/m`;
};

const formatAnnualRate = (rate: number): string =>
  `${Math.round(rate * 1000) / 10} %`;

const parseAnnualRate = (value: string | undefined, fallback: number): number => {
  const parsed = parseNumeric(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/**
 * Minimum Required Contributions Chart Component
 * Displays the minimum required monthly contributions to reach investment goals
 */
export function MinRequiredContributionsChart({ title, data, fullData, config }: MinRequiredContributionsChartProps): React.JSX.Element {
  const { isPrivacyMode } = usePrivacyMode();
  const fullDataSet = fullData && fullData.length > 0 ? fullData : data;
  const plannedContributionAmount = config.planned_monthly_contribution;
  const plannedContributionUntil = config.planned_monthly_contributions_until;
  const nearTermGrowthRate = parseAnnualRate(
    config.annual_growth_rate_near_term,
    APP_CONFIG.DEFAULTS.ANNUAL_GROWTH_RATE_NEAR_TERM
  );
  const longTermGrowthRate = parseAnnualRate(
    config.annual_growth_rate_long_term,
    APP_CONFIG.DEFAULTS.ANNUAL_GROWTH_RATE_LONG_TERM
  );
  const nearTermGrowthLabel = isPrivacyMode
    ? PRIVACY_RATE_MASK
    : formatAnnualRate(nearTermGrowthRate);
  const longTermGrowthLabel = isPrivacyMode
    ? PRIVACY_RATE_MASK
    : formatAnnualRate(longTermGrowthRate);
  const legendPlannedUntilDate = plannedContributionUntil
    ? parseLocalCalendarDate(plannedContributionUntil)
    : null;
  const hasValidPlannedUntil = legendPlannedUntilDate !== null
    && !Number.isNaN(legendPlannedUntilDate.getTime());
  const cutoffLabel = isPrivacyMode
    ? PRIVACY_DATE_MASK
    : plannedContributionUntil || 'the planned-until month';
  const configuredGrowthDescription = hasValidPlannedUntil
    ? `${nearTermGrowthLabel} through ${cutoffLabel} inclusive, then ${longTermGrowthLabel}`
    : `${nearTermGrowthLabel} for the full projection (no valid planned-until date is configured)`;
  const plannedAmountLabel = isPrivacyMode
    ? `${PRIVACY_VALUE_MASK} €/month`
    : `${plannedContributionAmount || 'the configured amount'} €/month`;
  const plannedRequirementDescription = hasValidPlannedUntil
    ? `${plannedAmountLabel} through ${cutoffLabel} inclusive; the requirement is recalculated through that month, then its cutoff value is displayed unchanged afterward`
    : `${plannedAmountLabel} on every monthly step until and including the goal month; the requirement is recalculated until the goal month`;
  const plannedContributionDescription = `Growth assumptions used to solve the requirement: ${configuredGrowthDescription}. Contributions: ${plannedRequirementDescription}. The target starts from the first portfolio value (index-adjusted when available).`;
  const legendItems = React.useMemo<LegendItem[]>(() => ([
    {
      label: 'Percentage (left Y axis)',
      description: 'Progress from the initial required monthly contribution toward zero monthly contribution. This is an axis guide, not a separate projection.',
      variant: 'note'
    },
    {
      label: 'Min required contribution',
      description: `Growth assumptions used at each recorded point: ${configuredGrowthDescription}. Contributions: the chart solves the constant minimum monthly amount that would be added from that point until and including the goal month.`,
      color: '#3b82f6',
      variant: 'area'
    },
    {
      label: 'Target min contribution',
      description: `Growth assumptions used when the latest requirement was solved: ${configuredGrowthDescription}. Contributions: the latest solved constant amount is displayed unchanged and assumed to be added on every future monthly step until and including the goal month.`,
      color: '#10b981',
      variant: 'line'
    },
    {
      label: 'Contribution (index trend)',
      description: `Growth assumptions used at each point: ${configuredGrowthDescription}. “Index trend” adjusts the recorded portfolio value; it does not replace those future growth rates. Contributions: the constant minimum monthly amount solved at each adjusted value.`,
      color: '#8b5cf6',
      strokeDasharray: '5 5',
      variant: 'line'
    },
    {
      label: 'Target (index trend)',
      description: `Growth assumptions used when the latest adjusted requirement was solved: ${configuredGrowthDescription}. Contributions: that constant amount is displayed unchanged and assumed to be added on every future monthly step until and including the goal month.`,
      color: '#10b981',
      strokeDasharray: '5 5',
      variant: 'line'
    },
    {
      label: 'Expected estimate',
      description: `Growth assumptions used to solve the requirement: ${configuredGrowthDescription}. Contributions: ${plannedRequirementDescription}. This estimate starts from the latest portfolio value (index-adjusted when available).`,
      color: '#06b6d4',
      variant: 'line'
    },
    {
      label: 'Planned target',
      description: plannedContributionDescription,
      color: '#f59e0b',
      variant: 'line'
    },
    {
      label: 'Scenario markers',
      description: `Growth: ${nearTermGrowthLabel} from the latest portfolio value (index-adjusted when available) through ${cutoffLabel} inclusive, then ${longTermGrowthLabel}. Contributions: each dot applies its named scenario through the cutoff and shows the constant minimum monthly amount required afterward until and including the goal month.`,
      variant: 'note',
      hidden: !hasValidPlannedUntil
    }
  ]), [
    configuredGrowthDescription,
    cutoffLabel,
    hasValidPlannedUntil,
    nearTermGrowthLabel,
    longTermGrowthLabel,
    plannedContributionDescription,
    plannedRequirementDescription
  ]);
  // Add target line data to the main dataset
  const chartData = React.useMemo(() => {
    if (!data || data.length === 0) return [];
    
    // Find the last date where we have actual stock data
    let lastStockDataIndex = -1;
    for (let i = data.length - 1; i >= 0; i--) {
      const item = data[i];
      if (item?.stocks_in_eur && parseFloat(item.stocks_in_eur.toString()) > 0) {
        lastStockDataIndex = i;
        break;
      }
    }
    const lastStockDataDate = lastStockDataIndex >= 0
      ? data[lastStockDataIndex]?.investment_date
      : data[0]?.investment_date;
    
    // Create target line points only for the existing data range
    const enhancedData = data.map((item) => {
      let targetLineValue = null;
      let minRequiredContributionArea = null;
      let minRequiredContributionLine = null;
      let minRequiredContributionAdjustedArea = null;
      let minRequiredContributionAdjustedLine = null;
      
      targetLineValue = typeof item.plannedMinRequiredContribution === 'number'
        ? item.plannedMinRequiredContribution
        : null;
      
      // Split minRequiredContribution into area (with data) and line (projection)
      // Include transition point in line to avoid gap
      if (item.investment_date <= lastStockDataDate) {
        // Up to and including last stock data: show as area
        minRequiredContributionArea = item.minRequiredContribution;
        // Include transition point in line for continuity
        if (item.investment_date.getTime() === lastStockDataDate.getTime()) {
          minRequiredContributionLine = item.minRequiredContribution;
        }
      } else {
        // After last stock data: show as line only
        minRequiredContributionLine = item.minRequiredContribution;
      }
      
      // Split minRequiredContributionAdjustedForEUNLTrend
      // Up to latest data: show as line (matching StockChart style)
      // After latest data: show as line (green)
      if (item.investment_date <= lastStockDataDate) {
        // Up to and including last stock data: show as line (purple dashed, matching StockChart)
        minRequiredContributionAdjustedArea = item.minRequiredContributionAdjustedForEUNLTrend;
        // Include transition point in line for continuity
        if (item.investment_date.getTime() === lastStockDataDate.getTime()) {
          minRequiredContributionAdjustedLine = item.minRequiredContributionAdjustedForEUNLTrend;
        }
      } else {
        // After last stock data: show as line only (green)
        minRequiredContributionAdjustedLine = item.minRequiredContributionAdjustedForEUNLTrend;
      }
      
      const result = {
        ...item,
        targetLine: targetLineValue,
        minRequiredContributionArea,
        minRequiredContributionLine,
        minRequiredContributionAdjustedArea,
        minRequiredContributionAdjustedLine
      };
      return result;
    });
    
    return enhancedData;
  }, [data]);
  const baseRightAxisDomain = React.useMemo(() => {
    if (!chartData || chartData.length === 0) return [0, 0] as [number, number];
    const keys = [
      'minRequiredContributionArea',
      'minRequiredContributionLine',
      'minRequiredContributionAdjustedArea',
      'minRequiredContributionAdjustedLine',
      'targetLine',
      'expectedMinRequiredContribution'
    ] as const;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    chartData.forEach((item) => {
      keys.forEach((key) => {
        const value = item[key];
        if (typeof value === 'number' && Number.isFinite(value)) {
          min = Math.min(min, value);
          max = Math.max(max, value);
        }
      });
    });
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return [0, 0] as [number, number];
    }
    return [min, max] as [number, number];
  }, [chartData]);

  const plannedUntilDate = React.useMemo(() => {
    if (!config.planned_monthly_contributions_until) return null;
    const parsed = parseLocalCalendarDate(config.planned_monthly_contributions_until);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed;
  }, [config.planned_monthly_contributions_until]);

  const plannedUntilX = React.useMemo(() => {
    if (!plannedUntilDate || !chartData || chartData.length === 0) return null;
    return findDateLabelForMonth(chartData, plannedUntilDate);
  }, [chartData, plannedUntilDate]);

  const scenarioResults = React.useMemo((): ScenarioResult[] => {
    if (!plannedUntilDate || !plannedUntilX) return [];
    if (!fullDataSet || fullDataSet.length === 0) return [];
    const baseMonthlyContribution = parseNumeric(config.planned_monthly_contribution || '0');
    const plannedMonthlyContribution = Number.isFinite(baseMonthlyContribution) ? baseMonthlyContribution : 0;
    const investmentGoal = parseNumeric(config.investment_goal || APP_CONFIG.DEFAULTS.INVESTMENT_GOAL.toString());
    if (!Number.isFinite(investmentGoal)) {
      return [];
    }

    const firstDate = fullDataSet[0]?.investment_date;
    const lastDate = fullDataSet[fullDataSet.length - 1]?.investment_date;
    if (!firstDate || !lastDate) return [];
    const plannedUntilIndex = fullDataSet.findIndex((item) => (
      isSameMonth(item.investment_date, plannedUntilDate)
    ));
    if (plannedUntilIndex < 0) return [];

    const latestIndex = [...fullDataSet]
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => typeof item.stocks_in_eur === 'number' && Number.isFinite(item.stocks_in_eur) && item.stocks_in_eur > 0)
      .pop()?.index ?? -1;

    if (latestIndex < 0) return [];
    const latestPoint = fullDataSet[latestIndex];
    const latestDate = latestPoint.investment_date;
    if (isDateAfterMonth(latestDate, plannedUntilDate)) return [];
    if (plannedUntilIndex < latestIndex) return [];

    const startValueRaw = typeof latestPoint.stocks_in_eur_adjusted_for_eunl_trend === 'number'
      && Number.isFinite(latestPoint.stocks_in_eur_adjusted_for_eunl_trend)
      ? latestPoint.stocks_in_eur_adjusted_for_eunl_trend
      : latestPoint.stocks_in_eur;

    if (typeof startValueRaw !== 'number' || !Number.isFinite(startValueRaw)) {
      return [];
    }

    const monthlyContributionForScenario = (
      scenario: ScenarioDefinition,
      monthIndex: number,
      baseContribution: number
    ): number => {
      switch (scenario.kind) {
        case 'monthly-delta': {
          const delta = scenario.delta ?? 0;
          return clampMin(baseContribution + delta, 0);
        }
        case 'lump-sum':
          return baseContribution;
        case 'pause': {
          const pauseMonths = scenario.months ?? 0;
          return monthIndex <= pauseMonths ? 0 : baseContribution;
        }
        default:
          return baseContribution;
      }
    };

    return CONTRIBUTION_SCENARIOS.map((scenario) => {
      let projectionValue = startValueRaw;
      const isLoanRepay = scenario.kind === 'loan-repay';
      let debtRemaining = isLoanRepay ? (scenario.amount ?? 0) : 0;
      if (scenario.kind === 'lump-sum') {
        projectionValue += scenario.amount ?? 0;
      }

      const stepsToPlanned = plannedUntilIndex - latestIndex;
      for (let stepIndex = 1; stepIndex <= stepsToPlanned; stepIndex += 1) {
        const stepDate = fullDataSet[latestIndex + stepIndex]?.investment_date ?? plannedUntilDate;
        const appliesPlanned = isDateInOrBeforeMonth(stepDate, plannedUntilDate);
        const baseContribution = appliesPlanned ? plannedMonthlyContribution : 0;
        let contribution = monthlyContributionForScenario(scenario, stepIndex, baseContribution);

        if (isLoanRepay) {
          contribution = baseContribution;
          if (stepIndex >= 2 && debtRemaining > 0) {
            const payment = Math.min(baseContribution, debtRemaining);
            debtRemaining -= payment;
            contribution = baseContribution - payment;
          }
          if (stepIndex === 1) {
            contribution += scenario.amount ?? 0;
          }
        }

        const monthlyGrowthRate = getAnnualGrowthRateForDate(config, stepDate) / 12;
        projectionValue = projectionValue * (1 + monthlyGrowthRate) + contribution;
      }

      const requiredAtPlanned = calculateRequiredMonthlyContributionForDatesRaw(
        projectionValue,
        investmentGoal,
        config,
        plannedUntilDate,
        lastDate
      );

      return {
        id: scenario.id,
        label: scenario.label,
        shortLabel: scenario.shortLabel,
        color: scenario.color,
        x: plannedUntilX,
        y: requiredAtPlanned
      };
    }).filter((scenario) => Number.isFinite(scenario.y));
  }, [
    config,
    config.investment_goal,
    config.planned_monthly_contribution,
    fullDataSet,
    plannedUntilDate,
    plannedUntilX
  ]);

  const orderedScenarioResults = React.useMemo(() => {
    if (scenarioResults.length === 0) return scenarioResults;
    const orderMap = new Map(CONTRIBUTION_SCENARIOS.map((scenario, index) => [scenario.id, index]));
    return [...scenarioResults].sort((a, b) => {
      const orderA = orderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const orderB = orderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return orderA - orderB;
    });
  }, [scenarioResults]);

  const rightAxisDomain = React.useMemo(() => {
    if (orderedScenarioResults.length === 0) return baseRightAxisDomain;

    const markerValues = orderedScenarioResults
      .map((scenario) => scenario.y)
      .filter((value) => Number.isFinite(value));
    if (markerValues.length === 0) return baseRightAxisDomain;

    const min = Math.min(baseRightAxisDomain[0], ...markerValues);
    const max = Math.max(baseRightAxisDomain[1], ...markerValues);
    const span = max - min;
    // Leave room for the marker circles and their labels at either edge.
    const padding = Math.max(span * 0.04, Math.max(Math.abs(min), Math.abs(max)) * 0.01, 1);
    return [min - padding, max + padding] as [number, number];
  }, [baseRightAxisDomain, orderedScenarioResults]);
  const progressAxis = React.useMemo(() => {
    const firstValue = chartData.length > 0 ? chartData[0]?.minRequiredContribution : null;
    if (typeof firstValue !== 'number' || !Number.isFinite(firstValue) || firstValue <= 0) {
      return { ticks: [] as number[], entries: [] as Array<{ value: number; label: string }>, labelByValue: new Map<number, string>() };
    }
    const percentSteps = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    const entries = percentSteps.map((percent) => ({
      value: firstValue * (1 - percent / 100),
      label: `${percent} %`
    }));
    const [domainMin, domainMax] = rightAxisDomain;
    const visibleEntries = entries.filter((entry) => entry.value >= domainMin && entry.value <= domainMax);
    const usedEntries = visibleEntries.length > 0 ? visibleEntries : entries;
    const ticks = usedEntries.map((entry) => entry.value);
    const labelByValue = new Map<number, string>();
    usedEntries.forEach((entry) => {
      labelByValue.set(entry.value, entry.label);
    });
    return { ticks, entries: usedEntries, labelByValue };
  }, [chartData, rightAxisDomain]);
  const isWithinRightAxisDomain = React.useCallback((value: number) => {
    return value >= rightAxisDomain[0] && value <= rightAxisDomain[1];
  }, [rightAxisDomain]);
  const leftAnchorX = React.useMemo(() => {
    return chartData.length > 0 ? chartData[0]?.dateFormatted : null;
  }, [chartData]);
  const latestAdjustedContributionPoint = React.useMemo(() => {
    const latestWithAdjusted = [...chartData]
      .reverse()
      .find((item) => typeof item.minRequiredContributionAdjustedArea === 'number');
    if (!latestWithAdjusted) return null;
    return {
      x: latestWithAdjusted.dateFormatted,
      y: latestWithAdjusted.minRequiredContributionAdjustedArea as number
    };
  }, [chartData]);
  const latestContributionSummary = React.useMemo(() => {
    const latestRecordedPoint = [...data]
      .reverse()
      .find((item) => typeof item.stocks_in_eur === 'number'
        && Number.isFinite(item.stocks_in_eur)
        && item.stocks_in_eur > 0);
    if (!latestRecordedPoint) return null;

    const indexTrendContribution = latestRecordedPoint.minRequiredContributionAdjustedForEUNLTrend;
    const minRequiredContribution = latestRecordedPoint.minRequiredContribution;
    if (typeof indexTrendContribution !== 'number'
      || !Number.isFinite(indexTrendContribution)
      || typeof minRequiredContribution !== 'number'
      || !Number.isFinite(minRequiredContribution)) {
      return null;
    }

    return {
      indexTrendContribution,
      minRequiredContribution
    };
  }, [data]);
  const formatLatestContribution = React.useCallback((value: number) => (
    isPrivacyMode ? `${PRIVACY_VALUE_MASK} €` : formatCurrency(value)
  ), [isPrivacyMode]);
  const rawSavingsTargets = React.useMemo(
    () => calculateRawSavingsTargets(fullDataSet, config, MONTHLY_MINIMUM_REDUCTION),
    [fullDataSet, config]
  );

  return (
    <div className="bg-card border border-gray-600 rounded-lg p-2 sm:p-6">
      <div className="mb-4">
        <h3 className="text-lg font-semibold">{title}</h3>
      </div>
      <ResponsiveContainer width="100%" height={APP_CONFIG.UI.CHART_HEIGHT}>
        <AreaChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis 
            dataKey="dateFormatted"
            tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
            axisLine={{ stroke: 'hsl(var(--border))' }}
            tickFormatter={(value) => formatPrivacyAwareDateTick(value, isPrivacyMode)}
          />
          <YAxis 
            yAxisId="progress"
            type="number"
            tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
            axisLine={{ stroke: 'hsl(var(--border))' }}
            ticks={progressAxis.ticks.length > 0 ? progressAxis.ticks : undefined}
            domain={rightAxisDomain}
            tickFormatter={(value) => {
              const numericValue = typeof value === 'number' ? value : parseFloat(String(value));
              if (Number.isNaN(numericValue)) return '';
              const directLabel = progressAxis.labelByValue.get(numericValue);
              if (directLabel) return directLabel;
              let closestLabel = '';
              let closestDistance = Number.POSITIVE_INFINITY;
              progressAxis.entries.forEach((entry) => {
                const distance = Math.abs(entry.value - numericValue);
                if (distance < closestDistance) {
                  closestDistance = distance;
                  closestLabel = entry.label;
                }
              });
              return closestLabel;
            }}
            interval={0}
            width={46}
            orientation="left"
          />
          <YAxis 
            tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
            axisLine={{ stroke: 'hsl(var(--border))' }}
            tickFormatter={(value) => isPrivacyMode ? '•••' : formatCurrency(value)}
            domain={rightAxisDomain}
            orientation="right"
          />
          {!isPrivacyMode && (
            <Tooltip 
              contentStyle={{
                backgroundColor: 'hsl(var(--popover))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
                boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.3)',
                color: 'hsl(var(--popover-foreground))'
              }}
              itemSorter={(item) => {
                const rawValue = Array.isArray(item.value) ? item.value[0] : item.value;
                const numericValue = Number(rawValue);
                return Number.isFinite(numericValue) ? -numericValue : 0;
              }}
              formatter={(value, name) => {
                const label = name === 'minRequiredContributionArea' ? 'Min required contribution' : 
                             name === 'minRequiredContributionLine' ? 'Target min contribution' :
                             name === 'minRequiredContributionAdjustedArea' ? 'Contribution (index trend)' :
                             name === 'minRequiredContributionAdjustedLine' ? 'Target (index trend)' :
                             name === 'expectedMinRequiredContribution' ? 'Expected estimate' :
                             name === 'targetLine' ? 'Planned target' : 'Unknown';
                return [formatCurrency(value as number), label];
              }}
            />
          )}
          {latestAdjustedContributionPoint !== null
            && leftAnchorX
            && isWithinRightAxisDomain(latestAdjustedContributionPoint.y) && (
            <ReferenceLine
              segment={[
                { x: leftAnchorX, y: latestAdjustedContributionPoint.y },
                { x: latestAdjustedContributionPoint.x, y: latestAdjustedContributionPoint.y }
              ]}
              stroke="#6b7280"
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
            />
          )}
          {plannedUntilX && (
            <ReferenceLine
              x={plannedUntilX}
              stroke="#6b7280"
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
            />
          )}
          {orderedScenarioResults
            .filter((scenario) => isWithinRightAxisDomain(scenario.y))
            .map((scenario, index) => (
              <ReferenceDot
                key={`scenario-${scenario.id}`}
                x={scenario.x}
                y={scenario.y}
                r={4}
                fill={scenario.color}
                stroke="#ffffff"
                strokeWidth={1.25}
                ifOverflow="extendDomain"
              >
                <Label
                  value={isPrivacyMode ? PRIVACY_VALUE_MASK : scenario.shortLabel}
                  position={index % 2 === 0 ? 'top' : 'bottom'}
                  fill={scenario.color}
                  fontSize={10}
                  fontWeight="bold"
                />
              </ReferenceDot>
            ))}
          <Area 
            type="monotone" 
            dataKey="minRequiredContributionArea"
            stroke="#3b82f6" 
            fill="#3b82f6"
            fillOpacity={0.3}
            strokeWidth={1}
            dot={false}
            activeDot={{ r: 3, fill: '#3b82f6' }}
          />
          <Line 
            type="monotone" 
            dataKey="minRequiredContributionLine"
            stroke="#10b981" 
            strokeWidth={1}
            dot={false}
            activeDot={{ r: 3, fill: '#10b981' }}
          />
          <Line 
            type="monotone" 
            dataKey="minRequiredContributionAdjustedArea"
            stroke="#8b5cf6" 
            strokeWidth={1}
            strokeDasharray="5 5"
            dot={true}
            activeDot={{ r: 3, fill: '#8b5cf6' }}
          />
          {latestAdjustedContributionPoint !== null && (
            <ReferenceDot
              x={latestAdjustedContributionPoint.x}
              y={latestAdjustedContributionPoint.y}
              r={4}
              fill="none"
              stroke="#ffffff"
              strokeWidth={1.25}
              ifOverflow="extendDomain"
              className="pulse-ring"
            />
          )}
          <Line 
            type="monotone" 
            dataKey="minRequiredContributionAdjustedLine"
            stroke="#10b981" 
            strokeWidth={1}
            strokeDasharray="5 5"
            dot={false}
            activeDot={{ r: 3, fill: '#10b981' }}
          />
          <Line 
            type="monotone"
            dataKey="expectedMinRequiredContribution"
            stroke="#06b6d4"
            strokeWidth={1.5}
            dot={false}
            activeDot={{ r: 3, fill: '#06b6d4' }}
          />
          <Line 
            type="monotone" 
            dataKey="targetLine"
            stroke="#f59e0b" 
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, fill: '#f59e0b' }}
          />
          <Line 
            type="monotone"
            dataKey="minRequiredContributionArea"
            yAxisId="progress"
            stroke="rgba(0, 0, 0, 0)"
            strokeWidth={1}
            dot={false}
            activeDot={false}
            legendType="none"
            isAnimationActive={false}
            tooltipType="none"
          />
        </AreaChart>
      </ResponsiveContainer>
      {latestContributionSummary && (
        <div
          className="mt-2 text-sm"
          data-testid="latest-contribution-summary"
          aria-label="Latest contribution values"
        >
          <div className="text-xs font-medium text-muted-foreground">Latest recorded values</div>
          <div className="mt-1.5 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-x-6">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-[#8b5cf6]"
                aria-hidden="true"
              />
              <span className="min-w-0">Contribution (index trend)</span>
              <span className="ml-auto whitespace-nowrap font-semibold tabular-nums text-foreground sm:ml-1">
                {formatLatestContribution(latestContributionSummary.indexTrendContribution)}
              </span>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-[#3b82f6]"
                aria-hidden="true"
              />
              <span className="min-w-0">Min required contribution</span>
              <span className="ml-auto whitespace-nowrap font-semibold tabular-nums text-foreground sm:ml-1">
                {formatLatestContribution(latestContributionSummary.minRequiredContribution)}
              </span>
            </div>
          </div>
        </div>
      )}
      {rawSavingsTargets.length > 0 && (
        <section className="mt-3 border-t border-border pt-3 text-sm" aria-label="Raw savings targets">
          <div className="font-medium">Raw savings needed for a lower monthly minimum</div>
          <p className="text-xs text-muted-foreground">
            Aim to reduce the previous month’s minimum by {formatCurrency(MONTHLY_MINIMUM_REDUCTION)}/month, down to zero.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 sm:gap-4">
            {rawSavingsTargets.map(({ date, balance, monthlyMinimum, shortfall }) => {
              const isNextMonth = shortfall === null;
              const monthLabel = isPrivacyMode
                ? PRIVACY_DATE_MASK
                : date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

              return (
                <div key={isNextMonth ? 'next-month' : 'latest-month'}>
                  <div className="text-xs text-muted-foreground">
                    {isNextMonth ? 'Next month' : 'Latest recorded month'} · {monthLabel}
                  </div>
                  <div>
                    <span className="font-semibold tabular-nums">{formatLatestContribution(Math.ceil(balance))}</span>
                    {' for a '}
                    <span className="tabular-nums">{formatLatestContribution(monthlyMinimum)}/month</span>
                    {' minimum'}
                  </div>
                  {shortfall !== null && (
                    <div className="text-xs text-muted-foreground">
                      {shortfall > 0
                        ? `Additional savings needed ${formatLatestContribution(Math.ceil(shortfall))}`
                        : 'Target met'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {orderedScenarioResults.length > 0 && plannedUntilX && (
        <div className="mt-3 text-xs text-muted-foreground">
          <div className="font-semibold text-foreground">
            Scenario markers at {isPrivacyMode ? PRIVACY_DATE_MASK : plannedUntilX}
          </div>
          <div className="mt-2 flex flex-col gap-1">
            {orderedScenarioResults.map((scenario) => (
              <div key={`scenario-summary-${scenario.id}`} className="flex items-center gap-2">
                <span
                  className="inline-flex h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: scenario.color }}
                  aria-hidden="true"
                />
                <span className="flex-1">
                  {isPrivacyMode ? maskNumericText(scenario.label) : scenario.label}
                </span>
                <span className="font-semibold text-foreground">
                  {isPrivacyMode ? PRIVACY_VALUE_MASK : formatCurrencyPerMonth(scenario.y)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <ChartLegend items={legendItems} />
    </div>
  );
}
