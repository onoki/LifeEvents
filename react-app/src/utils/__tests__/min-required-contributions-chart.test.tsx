import { render, screen, within } from '@testing-library/react';
import { MinRequiredContributionsChart } from '../../components/charts/MinRequiredContributionsChart';
import type { ChartDataPoint, Config } from '../../types';
import { calculateTargetWithFixedContribution } from '../financial-utils';
import { PRIVACY_DATE_MASK, PRIVACY_VALUE_MASK } from '../privacy-utils';

const config: Config = {
  investment_goal: '500000',
  annual_growth_rate_near_term: '0.05',
  annual_growth_rate_long_term: '0.04',
  planned_monthly_contribution: '750',
};

const chartData: ChartDataPoint[] = [
  {
    investment_date: new Date(2026, 0, 1),
    dateFormatted: 'Jan 26',
    stocks_in_eur: 100000,
    minRequiredContribution: 1500,
    minRequiredContributionAdjustedForEUNLTrend: 1400,
  },
  {
    investment_date: new Date(2026, 1, 1),
    dateFormatted: 'Feb 26',
    stocks_in_eur: 110000,
    minRequiredContribution: 1200,
    minRequiredContributionAdjustedForEUNLTrend: 1100,
  },
  {
    investment_date: new Date(2026, 2, 1),
    dateFormatted: 'Mar 26',
    minRequiredContribution: 50,
    minRequiredContributionAdjustedForEUNLTrend: 40,
  },
];

describe('MinRequiredContributionsChart latest contribution summary', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('shows the two hover-equivalent values from the latest recorded month below the chart', () => {
    render(
      <MinRequiredContributionsChart
        title="Minimum required contributions"
        data={chartData}
        fullData={chartData}
        config={config}
      />
    );

    const summary = screen.getByTestId('latest-contribution-summary');
    expect(within(summary).getByText('Latest recorded values')).toBeInTheDocument();
    expect(within(summary).getByText('Contribution (index trend)')).toBeInTheDocument();
    expect(within(summary).getByText('1 100 €')).toBeInTheDocument();
    expect(within(summary).getByText('Min required contribution')).toBeInTheDocument();
    expect(within(summary).getByText('1 200 €')).toBeInTheDocument();
    expect(summary).not.toHaveTextContent('40 €');
    expect(summary).not.toHaveTextContent('50 €');
  });

  it('masks both latest values in privacy mode while retaining their units', () => {
    window.history.replaceState({}, '', '/?privacy=true');

    const { container } = render(
      <MinRequiredContributionsChart
        title="Minimum required contributions"
        data={chartData}
        fullData={chartData}
        config={config}
      />
    );

    const summary = screen.getByTestId('latest-contribution-summary');
    expect(within(summary).getAllByText(`${PRIVACY_VALUE_MASK} €`)).toHaveLength(2);
    expect(summary).not.toHaveTextContent('1 100 €');
    expect(summary).not.toHaveTextContent('1 200 €');

    const accessibilityText = Array.from(container.querySelectorAll('[aria-label], [title]'))
      .flatMap((element) => [element.getAttribute('aria-label'), element.getAttribute('title')])
      .filter((value): value is string => value !== null)
      .join(' ');
    expect(accessibilityText).not.toMatch(/(?:1 100|1100|1 200|1200)/);
  });

  it('keeps valid zero contribution values visible', () => {
    const zeroContributionData: ChartDataPoint[] = chartData.map((point, index) => (
      index === 1
        ? {
            ...point,
            minRequiredContribution: 0,
            minRequiredContributionAdjustedForEUNLTrend: 0,
          }
        : point
    ));

    render(
      <MinRequiredContributionsChart
        title="Minimum required contributions"
        data={zeroContributionData}
        fullData={zeroContributionData}
        config={config}
      />
    );

    const summary = screen.getByTestId('latest-contribution-summary');
    expect(within(summary).getAllByText('0 €')).toHaveLength(2);
  });

  it('does not render a summary when there is no positive recorded portfolio value', () => {
    const projectionOnlyData: ChartDataPoint[] = chartData.map((point, index) => ({
      ...point,
      stocks_in_eur: index === 0 ? 0 : null,
    }));

    render(
      <MinRequiredContributionsChart
        title="Minimum required contributions"
        data={projectionOnlyData}
        fullData={projectionOnlyData}
        config={config}
      />
    );

    expect(screen.queryByTestId('latest-contribution-summary')).not.toBeInTheDocument();
  });
});

describe('MinRequiredContributionsChart raw savings targets', () => {
  const targetConfig: Config = {
    investment_goal: '1300',
    annual_growth_rate_near_term: '0',
    annual_growth_rate_long_term: '0',
  };
  const events = [
    { investment_date: new Date(2026, 0, 1), stocks_in_eur: '1000', eunl_rate_to_trend: '0.9' },
    { investment_date: new Date(2026, 1, 1), stocks_in_eur: '1100', eunl_rate_to_trend: '0.8' },
    { investment_date: new Date(2026, 2, 1) },
    { investment_date: new Date(2026, 3, 1) },
  ];

  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('uses the full series and raw balances for this month’s shortfall and next month’s target', () => {
    const fullData = calculateTargetWithFixedContribution(events, targetConfig);
    const { rerender } = render(
      <MinRequiredContributionsChart title="Contributions" data={fullData.slice(2)} fullData={fullData} config={targetConfig} />
    );

    const targets = screen.getByRole('region', { name: 'Raw savings targets' });
    expect(targets).toHaveTextContent('Latest recorded month · February 2026');
    expect(targets).toHaveTextContent('1 120 € for a 90 €/month minimum');
    expect(targets).toHaveTextContent('Additional savings needed 20 €');
    expect(targets).toHaveTextContent('Next month · March 2026');
    expect(targets).toHaveTextContent('1 210 € for a 90 €/month minimum');

    const updatedData = calculateTargetWithFixedContribution(
      events.map((event, index) => index === 2 ? { ...event, stocks_in_eur: '1210' } : event),
      targetConfig
    );
    rerender(<MinRequiredContributionsChart title="Contributions" data={updatedData} config={targetConfig} />);
    expect(targets).toHaveTextContent('Latest recorded month · March 2026');
    expect(targets).toHaveTextContent('1 210 € for a 90 €/month minimum');
    expect(targets).toHaveTextContent('Target met');
    expect(targets).not.toHaveTextContent('Next month');
  });

  it('masks dates, balances, monthly minimums, and shortfalls in privacy mode', () => {
    window.history.replaceState({}, '', '/?privacy=true');
    const data = calculateTargetWithFixedContribution(events, targetConfig);
    render(<MinRequiredContributionsChart title="Contributions" data={data} config={targetConfig} />);

    const targets = screen.getByRole('region', { name: 'Raw savings targets' });
    expect(targets).toHaveTextContent(`Latest recorded month · ${PRIVACY_DATE_MASK}`);
    expect(targets).toHaveTextContent(`Next month · ${PRIVACY_DATE_MASK}`);
    expect(targets).toHaveTextContent(`${PRIVACY_VALUE_MASK} € for a ${PRIVACY_VALUE_MASK} €/month minimum`);
    expect(targets).toHaveTextContent(`Additional savings needed ${PRIVACY_VALUE_MASK} €`);
    expect(targets).not.toHaveTextContent(/2026|1 120|1 210|90|20 €/);
  });
});
