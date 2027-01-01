import {
  formatCurrency,
  formatPercentage,
  processStocksData,
  calculateTargetWithFixedContribution,
  calculateExponentialTrend,
  getAnnualGrowthRateForDate,
  calculateSavingsTargetSummary,
  calculateRequiredMonthlyContributionForDatesRaw,
} from '../financial-utils';
import { parseLocalCalendarDate } from '../date-utils';
import type { Event } from '../../types';

describe('financial-utils', () => {
  describe('calculateSavingsTargetSummary', () => {
    it('matches next month’s expected estimate with planned contributions and the latest multiplier', () => {
      const config = {
        investment_goal: '1200',
        annual_growth_rate_near_term: '0.12',
        annual_growth_rate_long_term: '0.06',
        planned_monthly_contribution: '75',
        planned_monthly_contributions_until: '2026-03-01',
      };
      const goalDate = new Date(2026, 4, 1);
      const data = calculateTargetWithFixedContribution([
        { investment_date: new Date(2026, 0, 1), stocks_in_eur: '1000' },
        { investment_date: new Date(2026, 1, 4), stocks_in_eur: '1100', eunl_rate_to_trend: '0.9' },
        { investment_date: new Date(2026, 2, 4) },
        { investment_date: goalDate },
      ], config);
      const summary = calculateSavingsTargetSummary(data, config, 0.8)!;
      const next = summary.nextTarget!;
      expect(summary.recorded).toEqual({ date: new Date(2026, 1, 4), balance: 1100 });
      expect(next.date).toEqual(new Date(2026, 2, 1));
      expect(next.multiplier).toBe(0.8);
      expect(next.balance).toBeCloseTo((990 * 1.01 + 75) / 0.8);
      const targetMinimum = calculateRequiredMonthlyContributionForDatesRaw(next.balance * 0.8, 1200, config, next.date, goalDate);
      expect(targetMinimum).toBeCloseTo(data[2].expectedMinRequiredContribution!, 8);
      expect(targetMinimum).toBeLessThan(data[1].minRequiredContributionAdjustedForEUNLTrend!);

      const fallback = calculateSavingsTargetSummary(data, config, 0)!.nextTarget!;
      expect(fallback.multiplier).toBe(1);
      expect(fallback.hasEunlMultiplier).toBe(false);
      expect(fallback.balance).toBeCloseTo(next.balance * 0.8);
    });

    it('uses the flat expected estimate after planned contributions end', () => {
      const config = {
        investment_goal: '1300',
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
        planned_monthly_contribution: '50',
        planned_monthly_contributions_until: '2026-02-01',
      };
      const data = calculateTargetWithFixedContribution([
        { investment_date: new Date(2026, 1, 4), stocks_in_eur: '1100' },
        { investment_date: new Date(2026, 2, 4) },
        { investment_date: new Date(2026, 3, 4) },
      ], config);

      expect(data[1].expectedMinRequiredContribution).toBe(100);
      expect(calculateSavingsTargetSummary(data, config)?.nextTarget?.balance).toBe(1200);
    });

    it('keeps the recorded balance visible when the next month is already the goal month', () => {
      const config = { investment_goal: '2000' };
      const data = calculateTargetWithFixedContribution([
        { investment_date: new Date(2026, 4, 1), stocks_in_eur: '1100' },
        { investment_date: new Date(2026, 5, 6) },
      ], config);

      expect(calculateSavingsTargetSummary(data, config)).toEqual({
        recorded: { date: new Date(2026, 4, 1), balance: 1100 },
        nextTarget: null,
      });
    });
  });

  describe('calendar-month cutoff', () => {
    it('keeps a first-of-month cutoff in that month in every local timezone', () => {
      const config = {
        annual_growth_rate_near_term: '0.12',
        annual_growth_rate_long_term: '0.03',
        planned_monthly_contributions_until: '2024-02-01',
      };

      expect(getAnnualGrowthRateForDate(config, new Date(2024, 1, 29))).toBe(0.12);
      expect(getAnnualGrowthRateForDate(config, new Date(2024, 2, 1))).toBe(0.03);
    });
  });

  describe('formatCurrency', () => {
    it('should format currency values correctly', () => {
      expect(formatCurrency(1000)).toBe('1 000 €');
      expect(formatCurrency(1234567)).toBe('1 234 567 €');
      expect(formatCurrency(0)).toBe('0 €');
    });

    it('should round decimal values', () => {
      expect(formatCurrency(1000.7)).toBe('1 001 €');
      expect(formatCurrency(1000.4)).toBe('1 000 €');
    });
  });

  describe('formatPercentage', () => {
    it('should format percentage values with default precision', () => {
      expect(formatPercentage(12.3456)).toBe('12.346 %');
    });

    it('should format percentage values with custom precision', () => {
      expect(formatPercentage(12.3456, 2)).toBe('12.35 %');
      expect(formatPercentage(12.3456, 0)).toBe('12 %');
    });
  });

  describe('processStocksData', () => {
    const mockEvents: Event[] = [
      {
        investment_date: new Date('2024-01-01'),
        stocks_in_eur: '1000',
        category: 'Finance',
      },
      {
        investment_date: new Date('2024-02-01'),
        stocks_in_eur: '1100',
        category: 'Finance',
      },
      {
        investment_date: new Date('2024-03-01'),
        stocks_in_eur: '0', // Should be filtered out
        category: 'Finance',
      },
    ];

    it('should process stocks data correctly', () => {
      const result = processStocksData(mockEvents);
      
      expect(result).toHaveLength(3); // All items included (including 0 values)
      expect(result[0].stocks_in_eur).toBe(1000);
      expect(result[1].stocks_in_eur).toBe(1100);
      expect(result[2].stocks_in_eur).toBe(0);
    });

    it('should sort data by date', () => {
      const unsortedEvents: Event[] = [
        {
          investment_date: new Date('2024-02-01'),
          stocks_in_eur: '1100',
          category: 'Finance',
        },
        {
          investment_date: new Date('2024-01-01'),
          stocks_in_eur: '1000',
          category: 'Finance',
        },
      ];

      const result = processStocksData(unsortedEvents);
      
      expect(result[0].investment_date.getTime()).toBeLessThan(result[1].investment_date.getTime());
    });

    it('should filter out items without stocks data', () => {
      const eventsWithMixedData: Event[] = [
        {
          investment_date: new Date('2024-01-01'),
          stocks_in_eur: '1000',
          category: 'Finance',
        },
        {
          investment_date: new Date('2024-02-01'),
          category: 'Other',
        },
        {
          investment_date: new Date('2024-03-01'),
          stocks_in_eur: '',
          category: 'Finance',
        },
      ];

      const result = processStocksData(eventsWithMixedData);
      
      expect(result).toHaveLength(1);
      expect(result[0].stocks_in_eur).toBe(1000);
    });

    it('should handle empty array', () => {
      const result = processStocksData([]);
      expect(result).toHaveLength(0);
    });
  });

  describe('calculateTargetWithFixedContribution - minRequiredContribution', () => {
    it('keeps latest minRequiredContribution constant after last known stocks point (zero growth)', () => {
      const events: Event[] = [
        { investment_date: new Date('2024-01-01'), stocks_in_eur: '1000' },
        { investment_date: new Date('2024-02-01') },
        { investment_date: new Date('2024-03-01') },
        { investment_date: new Date('2024-04-01') },
      ];
      const config = {
        investment_goal: '1300', // Goal close to current for easy math
        annual_growth_rate_near_term: '0',  // Zero growth to hit linear branch
        annual_growth_rate_long_term: '0',
      };

      const result = calculateTargetWithFixedContribution(events as any, config);

      // totalMonths = 4 (Jan..Apr). For index 0 (Jan): monthsRemaining = 4 - 0 - 1 = 3
      // remaining = 1300 - 1000 = 300 => minRequiredContribution = 300 / 3 = 100
      const expectedMin = 100;
      expect(result).toHaveLength(4);
      expect(result[0].minRequiredContribution).toBeCloseTo(expectedMin, 6);
      expect(result[1].minRequiredContribution).toBeCloseTo(expectedMin, 6);
      expect(result[2].minRequiredContribution).toBeCloseTo(expectedMin, 6);
      expect(result[3].minRequiredContribution).toBeCloseTo(expectedMin, 6);
    });

    it('computes per-point minRequiredContribution up to latest stocks point, then holds constant (zero growth)', () => {
      const events: Event[] = [
        { investment_date: new Date('2024-01-01'), stocks_in_eur: '1000' }, // index 0
        { investment_date: new Date('2024-02-01') },                        // index 1 (no value)
        { investment_date: new Date('2024-03-01'), stocks_in_eur: '1300' }, // index 2 latest stocks
        { investment_date: new Date('2024-04-01') },                        // index 3 future
      ];
      const config = {
        investment_goal: '1600',
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
      };

      const result = calculateTargetWithFixedContribution(events as any, config);

      // totalMonths = 4
      // index 0: monthsRemaining = 4 - 0 - 1 = 3; remaining = 1600 - 1000 = 600 => 600/3 = 200
      // index 1: monthsRemaining = 4 - 1 - 1 = 2; currentValue = 0 (missing) => remaining = 1600 - 0 = 1600 => 1600/2 = 800
      // index 2: monthsRemaining = 4 - 2 - 1 = 1; currentValue = 1300 => remaining = 300 => 300/1 = 300 (latestMin)
      // index 3: uses latestMin = 300
      expect(result[0].minRequiredContribution).toBeCloseTo(200, 6);
      expect(result[1].minRequiredContribution).toBeCloseTo(800, 6);
      expect(result[2].minRequiredContribution).toBeCloseTo(300, 6);
      expect(result[3].minRequiredContribution).toBeCloseTo(300, 6);
    });

    it('computes expected value for current=200000, annual=0.07, monthsRemaining=207, goal=1000000', () => {
      const latestKnownDate = new Date('2024-01-01');
      const lastDate = new Date('2041-04-01'); // 207 months after 2024-01

      const events: Event[] = [
        { investment_date: latestKnownDate, stocks_in_eur: '200000' }, // latest stocks point
        { investment_date: new Date('2024-02-01') },
        { investment_date: lastDate }, // final horizon
      ];

      const config = {
        investment_goal: '1000000',
        annual_growth_rate_near_term: '0.07',
        annual_growth_rate_long_term: '0.07',
      };

      const result = calculateTargetWithFixedContribution(events as any, config);

      // Find index of latest known stocks point in result (should be 0 here)
      const latestIndex = result.findIndex(r => r.stocks_in_eur !== null && r.stocks_in_eur !== undefined);
      expect(latestIndex).toBeGreaterThanOrEqual(0);

      // Expected minRequiredContribution
      const annual = 0.07;
      const r = annual / 12;
      const n = 207;
      const current = 200000;
      const fvCurrent = current * Math.pow(1 + r, n);
      const remaining = 1000000 - fvCurrent;
      const annuityFactor = (Math.pow(1 + r, n) - 1) / r;
      const expected = Math.max(0, remaining / annuityFactor);

      expect(result[latestIndex].minRequiredContribution!).toBeCloseTo(expected, 6);
      // And for future points it should hold constant
      for (let i = latestIndex + 1; i < result.length; i++) {
        expect(result[i].minRequiredContribution!).toBeCloseTo(expected, 6);
      }
    });

    it('uses adjusted start + adjusted contribution so projections still reach the goal (zero growth)', () => {
      const events: Event[] = [
        { investment_date: new Date('2024-01-01'), stocks_in_eur: '100', eunl_rate_to_trend: '2' },
        { investment_date: new Date('2024-02-01') },
        { investment_date: new Date('2024-03-01') },
      ];
      const config = {
        investment_goal: '260',
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
      };

      const result = calculateTargetWithFixedContribution(events as any, config);

      expect(result).toHaveLength(3);
      expect(result[0].targetWithMinimumContribution).toBeCloseTo(200, 6);
      expect(result[1].targetWithMinimumContribution).toBeCloseTo(230, 6);
      expect(result[2].targetWithMinimumContribution).toBeCloseTo(260, 6);
      expect(result[0].targetWithFixedContribution).toBeCloseTo(200, 6);
      expect(result[1].targetWithFixedContribution).toBeCloseTo(230, 6);
      expect(result[2].targetWithFixedContribution).toBeCloseTo(260, 6);
    });

    it('projects growth scenario lines from the latest stock point', () => {
      const events: Event[] = [
        { investment_date: new Date('2024-01-01') },
        { investment_date: new Date('2024-02-01'), stocks_in_eur: '100' },
        { investment_date: new Date('2024-03-01') },
      ];
      const config = {
        investment_goal: '120',
        annual_growth_rate_near_term: '0.12',
        annual_growth_rate_long_term: '0.12',
      };

      const result = calculateTargetWithFixedContribution(events as any, config, 0.12);

      expect(result[0].lineWithPlusOnePercentGrowth).toBeNull();
      expect(result[0].lineWithMinusOnePercentGrowth).toBeNull();
      expect(result[0].lineWithTrendGrowth).toBeNull();

      expect(result[1].lineWithPlusOnePercentGrowth).toBeCloseTo(100, 6);
      expect(result[1].lineWithMinusOnePercentGrowth).toBeCloseTo(100, 6);
      expect(result[1].lineWithTrendGrowth).toBeCloseTo(100, 6);

      const annualGrowthRate = 0.12;
      const monthlyGrowthRate = annualGrowthRate / 12;
      const monthsRemaining = 1;
      const currentValue = 100;
      const futureValueOfCurrent = currentValue * Math.pow(1 + monthlyGrowthRate, monthsRemaining);
      const remainingToGoal = 120 - futureValueOfCurrent;
      const annuityFactor = (Math.pow(1 + monthlyGrowthRate, monthsRemaining) - 1) / monthlyGrowthRate;
      const expectedMinRequired = remainingToGoal / annuityFactor;
      const plusMonthly = (0.12 + 0.01) / 12;
      const minusMonthly = (0.12 - 0.01) / 12;
      const trendMonthly = 0.12 / 12;

      expect(result[2].lineWithPlusOnePercentGrowth).toBeCloseTo(100 * (1 + plusMonthly) + expectedMinRequired, 6);
      expect(result[2].lineWithMinusOnePercentGrowth).toBeCloseTo(100 * (1 + minusMonthly) + expectedMinRequired, 6);
      expect(result[2].lineWithTrendGrowth).toBeCloseTo(100 * (1 + trendMonthly) + expectedMinRequired, 6);
    });

    it('keeps fetched index-trend growth after the planned-contribution cutoff', () => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-01'), stocks_in_eur: '100' },
        { investment_date: parseLocalCalendarDate('2024-02-01') },
        { investment_date: parseLocalCalendarDate('2024-03-01') },
      ];
      const config = {
        investment_goal: '1000',
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
        planned_monthly_contribution: '10',
        planned_monthly_contributions_until: '2024-02-01',
      };

      const result = calculateTargetWithFixedContribution(events as any, config, 0.24);

      // The configured rates are both 0%, so this verifies that the fetched 2%
      // monthly index trend remains active in March, after the February cutoff.
      const indexMinimum = (1000 - 100 * Math.pow(1.02, 2)) / (1 + 1.02);
      [100, 102 + indexMinimum, 1000].forEach((expected, index) => {
        expect(result[index].lineWithTrendGrowth).toBeCloseTo(expected, 6);
      });
      // February includes the final planned payment. March's contribution is
      // solved from February's balance using the index rate, reaching the goal.
      [100, 112, 1000].forEach((expected, index) => {
        expect(result[index].lineWithTrendGrowthAndPlannedContribution).toBeCloseTo(expected, 6);
      });
    });

    it.each([0, 0.24, -0.12])('solves index + min using its own %p annual rate and the latest adjusted balance', (indexRate) => {
      const monthlyRate = indexRate / 12;
      const goal = 200 * Math.pow(1 + monthlyRate, 3)
        + 5 * (1 + (1 + monthlyRate) + Math.pow(1 + monthlyRate, 2));
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-01'), stocks_in_eur: '50' },
        { investment_date: parseLocalCalendarDate('2024-02-01'), stocks_in_eur: '100', eunl_rate_to_trend: '2' },
        ...['2024-03-01', '2024-04-01', '2024-05-01'].map(date => ({
          investment_date: parseLocalCalendarDate(date),
        })),
      ];
      const result = calculateTargetWithFixedContribution(events, {
        investment_goal: String(goal),
        annual_growth_rate_near_term: '0.12',
        annual_growth_rate_long_term: '0.06',
        planned_monthly_contribution: '99',
        planned_monthly_contributions_until: '2024-03-01',
      }, indexRate);

      expect(result[0].lineWithTrendGrowth).toBeNull();
      expect(result[1].lineWithTrendGrowth).toBe(200);
      for (let index = 2; index < result.length; index += 1) {
        const previous = result[index - 1].lineWithTrendGrowth!;
        const contribution = result[index].lineWithTrendGrowth! - previous * (1 + monthlyRate);
        expect(contribution).toBeCloseTo(5, 8);
      }
      expect(result[result.length - 1].lineWithTrendGrowth).toBeCloseTo(goal, 8);
    });

    it.each([100, 100 * Math.pow(1.01, 2)])('sets index + min contributions to zero when growth alone covers the %p goal', (goal) => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-01'), stocks_in_eur: '100' },
        { investment_date: parseLocalCalendarDate('2024-02-01') },
        { investment_date: parseLocalCalendarDate('2024-03-01') },
      ];
      const result = calculateTargetWithFixedContribution(events, {
        investment_goal: String(goal),
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
        planned_monthly_contributions_until: '2024-02-01',
      }, 0.12);

      [100, 101, 102.01].forEach((expected, index) => {
        expect(result[index].lineWithTrendGrowth).toBeCloseTo(expected, 8);
      });
    });

    it('does not start minimum contributions before the cutoff when the planned amount is zero', () => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-01'), stocks_in_eur: '100' },
        { investment_date: parseLocalCalendarDate('2024-02-01') },
        { investment_date: parseLocalCalendarDate('2024-03-01') },
      ];
      const config = {
        investment_goal: '300',
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
        planned_monthly_contribution: '0',
        planned_monthly_contributions_until: '2024-02-15',
      };

      const result = calculateTargetWithFixedContribution(events as any, config, 0);

      // February is still part of the planned phase, even with a zero amount.
      // The minimum contribution starts in March, the month after the cutoff.
      [100, 100, 300].forEach((expected, index) => {
        expect(result[index].lineWithTrendGrowthAndPlannedContribution).toBeCloseTo(expected, 6);
      });
    });

    it('recalculates a constant index contribution at the cutoff from the adjusted projected balance', () => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-01'), stocks_in_eur: '100', eunl_rate_to_trend: '2' },
        ...['2024-02-01', '2024-03-01', '2024-04-01', '2024-05-01'].map(date => ({
          investment_date: parseLocalCalendarDate(date),
        })),
      ];
      const cutoffBalance = 200 * 1.02 + 10;
      const goal = cutoffBalance * Math.pow(1.02, 3) + 5 * (1 + 1.02 + Math.pow(1.02, 2));
      const result = calculateTargetWithFixedContribution(events, {
        investment_goal: String(goal),
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
        planned_monthly_contribution: '10',
        planned_monthly_contributions_until: '2024-02-15',
      }, 0.24);

      expect(result[0].lineWithTrendGrowthAndPlannedContribution).toBe(200);
      expect(result[1].lineWithTrendGrowthAndPlannedContribution).toBe(cutoffBalance);
      for (let index = 2; index < result.length; index += 1) {
        const previous = result[index - 1].lineWithTrendGrowthAndPlannedContribution!;
        expect(result[index].lineWithTrendGrowthAndPlannedContribution! - previous * 1.02)
          .toBeCloseTo(5, 8);
      }
      expect(result[result.length - 1].lineWithTrendGrowthAndPlannedContribution).toBeCloseTo(goal, 8);
    });

    it('uses zero contributions without withdrawals when index growth alone exceeds the goal', () => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-31'), stocks_in_eur: '100' },
        { investment_date: parseLocalCalendarDate('2024-02-29') },
        { investment_date: parseLocalCalendarDate('2024-03-31') },
        { investment_date: parseLocalCalendarDate('2024-04-30') },
      ];
      const result = calculateTargetWithFixedContribution(events, {
        investment_goal: '110',
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
        planned_monthly_contribution: '10',
        planned_monthly_contributions_until: '2024-02-01',
      }, 0.12);

      [100, 111, 112.11, 113.2311].forEach((expected, index) => {
        expect(result[index].lineWithTrendGrowthAndPlannedContribution).toBeCloseTo(expected, 8);
      });
    });

    it('solves the index minimum from the latest balance when the cutoff is already past', () => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-03-01'), stocks_in_eur: '100' },
        { investment_date: parseLocalCalendarDate('2024-04-01') },
        { investment_date: parseLocalCalendarDate('2024-05-01') },
      ];
      const result = calculateTargetWithFixedContribution(events, {
        investment_goal: '300',
        annual_growth_rate_near_term: '0.12',
        annual_growth_rate_long_term: '0.12',
        planned_monthly_contribution: '10',
        planned_monthly_contributions_until: '2024-02-01',
      }, 0);

      [100, 200, 300].forEach((expected, index) => {
        expect(result[index].lineWithTrendGrowthAndPlannedContribution).toBeCloseTo(expected, 8);
      });
    });

    it('projects planned contribution line with fixed monthly contributions (zero growth)', () => {
      const events: Event[] = [
        { investment_date: new Date('2024-01-01'), stocks_in_eur: '100' },
        { investment_date: new Date('2024-02-01') },
        { investment_date: new Date('2024-03-01') },
      ];
      const config = {
        investment_goal: '1000',
        annual_growth_rate_near_term: '0',
        annual_growth_rate_long_term: '0',
        planned_monthly_contribution: '50',
      };

      const result = calculateTargetWithFixedContribution(events as any, config);

      expect(result[0].plannedContributionLine).toBeCloseTo(100, 6);
      expect(result[1].plannedContributionLine).toBeCloseTo(150, 6);
      expect(result[2].plannedContributionLine).toBeCloseTo(200, 6);
    });

    it('projects the growth-only goal path from the planned contribution cutoff', () => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-01'), stocks_in_eur: '100' },
        { investment_date: parseLocalCalendarDate('2024-02-01') },
        { investment_date: parseLocalCalendarDate('2024-03-01') },
        { investment_date: parseLocalCalendarDate('2024-04-01') },
      ];
      const config = {
        investment_goal: '1000',
        annual_growth_rate_near_term: '0.12',
        annual_growth_rate_long_term: '0.12',
        planned_monthly_contributions_until: '2024-02-15',
      };

      const result = calculateTargetWithFixedContribution(events as any, config);

      expect(result[0].growthOnlyGoalLine).toBeNull();
      expect(result[1].growthOnlyGoalLine).toBeCloseTo(1000 / Math.pow(1.01, 2), 6);
      expect(result[2].growthOnlyGoalLine).toBeCloseTo(1000 / 1.01, 6);
      expect(result[3].growthOnlyGoalLine).toBeCloseTo(1000, 6);
    });

    it('switches every configured-rate projection from near-term to long-term growth at the cutoff', () => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-01'), stocks_in_eur: '100' },
        { investment_date: parseLocalCalendarDate('2024-02-01') },
        { investment_date: parseLocalCalendarDate('2024-03-01') },
        { investment_date: parseLocalCalendarDate('2024-04-01') },
      ];
      const config = {
        investment_goal: '104',
        annual_growth_rate_near_term: '0.12',
        annual_growth_rate_long_term: '0',
        planned_monthly_contributions_until: '2024-02-01',
      };

      const result = calculateTargetWithFixedContribution(events as any, config);

      expect(result[0].minRequiredContribution).toBeCloseTo(1, 6);
      expect(result.map((point) => point.targetWithMinimumContribution)).toEqual([
        100,
        102,
        103,
        104,
      ]);
      expect(result.map((point) => point.targetWithFixedContribution)).toEqual([
        100,
        102,
        103,
        104,
      ]);
      expect(result[1].growthOnlyGoalLine).toBeCloseTo(104, 6);
      expect(result[3].growthOnlyGoalLine).toBeCloseTo(104, 6);
    });

    it('keeps near-term growth and planned contributions active for the entire cutoff month', () => {
      const events: Event[] = [
        { investment_date: parseLocalCalendarDate('2024-01-31'), stocks_in_eur: '100' },
        { investment_date: parseLocalCalendarDate('2024-02-29') },
        { investment_date: parseLocalCalendarDate('2024-03-31') },
      ];
      const config = {
        investment_goal: '111',
        annual_growth_rate_near_term: '0.12',
        annual_growth_rate_long_term: '0',
        planned_monthly_contribution: '10',
        planned_monthly_contributions_until: '2024-02-01',
      };

      const result = calculateTargetWithFixedContribution(events as any, config);

      // February 29 is still in the cutoff month: 1% growth plus the planned 10 EUR.
      expect(result[1].plannedContributionLine).toBeCloseTo(111, 6);
      // Long-term growth and no planned contribution begin in March.
      expect(result[2].plannedContributionLine).toBeCloseTo(111, 6);
    });
  });

  describe('calculateExponentialTrend', () => {
    it('returns trend stats and historical residual bounds that match exponential data', () => {
      const data = [
        { date: new Date('2024-01-01'), price: 100 },
        { date: new Date('2024-01-02'), price: 110 },
        { date: new Date('2024-01-03'), price: 121 },
      ];

      const result = calculateExponentialTrend(data);

      expect(result.data).toHaveLength(3);
      expect(result.trendStats).not.toBeNull();

      const firstPoint = result.data[0];
      const lastPoint = result.data[2];

      expect(firstPoint.trend).toBeCloseTo(firstPoint.price, 6);
      expect(lastPoint.trend).toBeCloseTo(lastPoint.price, 6);
      expect(firstPoint.multiplier).toBeCloseTo(1, 6);
      expect(lastPoint.multiplier).toBeCloseTo(1, 6);
      expect(firstPoint.trendUpperBound).toBeGreaterThanOrEqual(firstPoint.trendLowerBound);
      expect(lastPoint.trendUpperBound).toBeGreaterThanOrEqual(lastPoint.trendLowerBound);
    });

    it('constructs the historical sigma band multiplicatively in log space', () => {
      const logPeak = 0.3;
      const data = [
        { date: new Date('2024-01-01'), value: 1 },
        { date: new Date('2024-01-02'), value: Math.exp(logPeak) },
        { date: new Date('2024-01-03'), value: 1 },
      ];

      const result = calculateExponentialTrend(data);
      if (!result.trendStats) throw new Error('Expected trend statistics');

      const expectedSigma = logPeak * Math.sqrt(2 / 3);
      const point = result.data[1];

      expect(result.trendStats.standardDeviation).toBeCloseTo(expectedSigma, 10);
      expect(point.trendUpperBound / point.trend).toBeCloseTo(Math.exp(expectedSigma), 10);
      expect(point.trendLowerBound / point.trend).toBeCloseTo(Math.exp(-expectedSigma), 10);
      expect(point.trendUpperBound * point.trendLowerBound).toBeCloseTo(point.trend ** 2, 10);
    });

    it('does not produce a non-finite sigma when fewer than three valid observations remain', () => {
      const data = [
        { date: new Date('2024-01-01'), value: 100 },
        { date: new Date('2024-02-01'), value: 110 },
        { date: new Date('2024-03-01'), value: 0 },
      ];

      const result = calculateExponentialTrend(data);

      expect(result.trendStats).toBeNull();
      expect(result.data).toBe(data);
      expect(result.data[0].trendUpperBound).toBeUndefined();
    });
  });
});
