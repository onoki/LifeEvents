// Core data types
export interface Event {
  investment_date: Date;
  event?: string;
  name?: string;
  title?: string;
  category?: string;
  status?: string;
  duration?: string;
  durationDays?: number;
  stocks_in_eur?: string | number;
  eunl_rate_to_trend?: string | number;
}

export interface AfterGoalMonthlyCost {
  category: string;
  monthlySum: number;
  skipInflation: boolean;
}

export interface Condition {
  condition?: string;
  explanation_short?: string;
  explanation_long?: string;
}

export interface MiniReward {
  percentage: number;
  taken: boolean;
  takenRaw?: string;
}

export interface Config {
  [key: string]: string | undefined;
  investment_goal?: string;
  annual_growth_rate_near_term?: string;
  annual_growth_rate_long_term?: string;
  annual_inflation_rate?: string;
  effective_capital_income_tax_rate?: string;
  planned_monthly_contribution?: string;
  planned_monthly_contributions_until?: string;
  pension_known_date?: string;
  pension_expected_start_date?: string;
  pension_known_euros?: string;
  pension_expected_annual_increase?: string;
  pension_expected_tax_rate?: string;
}

export interface ChartDataPoint {
  investment_date: Date;
  dateFormatted: string;
  stocks_in_eur?: number | null;
  stocks_in_eur_adjusted_for_eunl_trend?: number | null;
  targetWithFixedContribution?: number;
  targetWithMinimumContribution?: number | null;
  lineWithMinusOnePercentGrowth?: number | null;
  lineWithPlusOnePercentGrowth?: number | null;
  lineWithTrendGrowth?: number | null;
  lineWithTrendGrowthAndPlannedContribution?: number | null;
  growthOnlyGoalLine?: number | null;
  plannedContributionLine?: number | null;
  plannedMinRequiredContribution?: number | null;
  expectedMinRequiredContribution?: number | null;
  minRequiredContribution?: number;
  minRequiredContributionAdjustedForEUNLTrend?: number;
}

export interface TrendStats {
  annualGrowthRate: number;
  standardDeviation: number;
}

export interface IndexDataPoint {
  date: Date;
  value: number | null;
  dateFormatted: string;
  trend?: number;
  trendUpperBound?: number;
  trendLowerBound?: number;
  multiplier?: number | null;
  isAboveUpperBound?: boolean;
  isBelowLowerBound?: boolean;
}

export interface MilestoneMarker {
  x: string;
  y: number;
  label: string;
  condition: number;
  achieved?: boolean;
}

// Component prop types
export interface KPICardsProps {
  data: Event[];
  config: Config;
  miniRewards: MiniReward[];
}

export interface StockChartsProps {
  data: Event[];
  config: Config;
  conditions: Condition[];
  afterGoalMonthlyCosts: AfterGoalMonthlyCost[];
  indexDataBySymbol: Record<string, IndexDataPoint[]>;
  indexTrendStatsBySymbol: Record<string, TrendStats | null>;
  onFetchIndexData: (symbol?: string) => Promise<void>;
  loading: boolean;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  averageIndexTrendStats?: TrendStats | null;
  indexError?: string | null;
  indexNotice?: string | null;
}

export interface StockChartProps {
  title: string;
  data: ChartDataPoint[];
  progressAxisData?: ChartDataPoint[];
  dataKey: string;
  config: Config;
  milestoneMarkers?: MilestoneMarker[];
  trendAnnualGrowthRate?: number | null;
  rawData?: Event[];
}

export interface IndexHistoryChartProps {
  title: string;
  indexDataBySymbol: Record<string, IndexDataPoint[]>;
  indexTrendStatsBySymbol: Record<string, TrendStats | null>;
  averageIndexTrendStats?: TrendStats | null;
  onFetchIndexData?: (symbol?: string) => Promise<void>;
  loading: boolean;
  stocksData: Event[];
  config: Config;
  viewMode: ViewMode;
  indexError?: string | null;
  indexNotice?: string | null;
}

export interface MinRequiredContributionsChartProps {
  title: string;
  data: ChartDataPoint[];
  fullData?: ChartDataPoint[];
  config: Config;
  latestEunlMultiplier?: number | null;
}

export interface RecentEventsTableProps {
  data: Event[];
}

export interface KPIChartProps {
  data: Event[];
  type: 'line' | 'pie';
}

export interface EventsOverTimeChartProps {
  data: Event[];
}

export interface CategoryDistributionChartProps {
  data: Event[];
}

// Hook return types
export interface UseDataReturn {
  data: Event[];
  config: Config;
  conditions: Condition[];
  afterGoalMonthlyCosts: AfterGoalMonthlyCost[];
  loading: boolean;
  indexLoading: boolean;
  error: string | null;
  status: string;
  loadData: (url: string) => Promise<void>;
  indexDataBySymbol: Record<string, IndexDataPoint[]>;
  indexTrendStatsBySymbol: Record<string, TrendStats | null>;
  averageIndexTrendStats?: TrendStats | null;
  fetchIndexData: (symbol?: string, policy?: 'manual' | 'automatic') => Promise<void>;
  indexError?: string | null;
  indexNotice?: string | null;
}

// API response types
export interface YahooFinanceResponse {
  chart: {
    result: Array<{
      timestamp: number[];
      indicators: {
        quote: Array<{
          close: (number | null)[];
        }>;
      };
    }>;
  };
}

// Utility types
export type ViewMode = 'recorded' | 'yearplushalf' | 'next2years' | 'planned' | 'full';

export interface MonthlyEventData {
  month: string;
  events: number;
}

export interface CategoryData {
  name: string;
  value: number;
}
