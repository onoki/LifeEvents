import React from 'react';
import { render, screen } from '@testing-library/react';
import { FocusedSavingsCard } from '../../components/kpi/FocusedSavingsCard';
import { PRIVACY_DATE_MASK, PRIVACY_RATE_MASK } from '../privacy-utils';

const mockKpiCalculations = {
  currentTime: new Date(2026, 8, 23),
};

jest.mock('../../hooks/use-kpi-calculations', () => ({
  useKPICalculations: () => mockKpiCalculations,
}));

describe('FocusedSavingsCard progress fill', () => {
  afterEach(() => {
    mockKpiCalculations.currentTime = new Date(2026, 8, 23);
    window.history.replaceState({}, '', '/');
  });

  it('keeps a very small non-zero fill proportional at the full track height', () => {
    render(
      <FocusedSavingsCard
        config={{ planned_monthly_contributions_until: '2030-12-01' }}
      />
    );

    const track = screen.getByTestId('focused-savings-progress-track');
    const fill = screen.getByTestId('focused-savings-progress-fill');

    const firstPhase = fill.firstElementChild as HTMLElement;
    const focusedWidth = parseFloat(fill.style.width) * (1 - parseFloat(firstPhase.style.width) / 100);
    expect(focusedWidth).toBeGreaterThan(0);
    expect(focusedWidth).toBeLessThan(1);
    expect(fill.style.minWidth).toBe('');
    expect(fill.style.height).toBe('');
    expect(fill).toHaveClass('h-full');
    expect(fill).toHaveStyle({ borderRadius: 'inherit' });
    expect(track).toHaveClass('rounded-lg', 'overflow-hidden');
    expect(screen.getByText(/^Overall 46\./)).toBeInTheDocument();
    expect(screen.getByText(/^Focused 0\./)).toBeInTheDocument();
  });

  it('ends the first phase at the transition when focused progress is zero', () => {
    mockKpiCalculations.currentTime = new Date(2026, 8, 14);

    render(
      <FocusedSavingsCard
        config={{ planned_monthly_contributions_until: '2030-12-01' }}
      />
    );

    const fill = screen.getByTestId('focused-savings-progress-fill');

    const marker = screen.getByTestId('focused-savings-phase-marker');
    expect(fill.style.width).toBe(marker.style.left);
    expect(fill.firstElementChild).toHaveStyle({ width: '100%' });
    expect(screen.getByText('Focused 0.00 %')).toBeInTheDocument();
    expect(fill.style.minWidth).toBe('');
  });

  it('shows both phases complete at the shared end date', () => {
    mockKpiCalculations.currentTime = new Date(2030, 11, 1);
    render(<FocusedSavingsCard config={{ planned_monthly_contributions_until: '2030-12-01' }} />);

    expect(screen.getByText('Overall 100.00 %')).toBeInTheDocument();
    expect(screen.getByText('Focused 100.00 %')).toBeInTheDocument();
    expect(screen.getByTestId('focused-savings-progress-fill')).toHaveStyle({ width: '100%' });
  });

  it('masks both percentages and all dates and hides the exact phase positions in privacy mode', () => {
    window.history.replaceState({}, '', '/?privacy=true');
    const { container } = render(
      <FocusedSavingsCard config={{ planned_monthly_contributions_until: '2030-12-01' }} />
    );

    expect(screen.getByText(`Overall ${PRIVACY_RATE_MASK}`)).toBeInTheDocument();
    expect(screen.getByText(`Focused ${PRIVACY_RATE_MASK}`)).toBeInTheDocument();
    expect(screen.getAllByText(PRIVACY_DATE_MASK)).toHaveLength(3);
    expect(container).not.toHaveTextContent(/2023-02-06|2026-09-14|2030-12-01/);
    expect(screen.queryByTestId('focused-savings-progress-fill')).not.toBeInTheDocument();
    expect(screen.queryByTestId('focused-savings-phase-marker')).not.toBeInTheDocument();
  });
});
