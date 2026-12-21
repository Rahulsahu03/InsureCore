import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { StatusBadge } from '../components/ui/StatusBadge';
import { KpiCard } from '../components/ui/KpiCard';
import { Shield } from 'lucide-react';

describe('InsureCore UI Components', () => {
  it('renders StatusBadge with formatted status label', () => {
    render(<StatusBadge status="SETTLEMENT_PENDING" />);
    expect(screen.getByText('SETTLEMENT PENDING')).toBeInTheDocument();
  });

  it('renders KpiCard title, value, and subtitle', () => {
    render(<KpiCard title="Active Policies" value={12} subtitle="All lines" icon={Shield} accent="emerald" />);
    expect(screen.getByText('Active Policies')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('All lines')).toBeInTheDocument();
  });
});
