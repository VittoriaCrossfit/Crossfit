'use client';

import { AdminDashboard } from '@/components/dashboards/admin';
import { AthleteDashboard } from '@/components/dashboards/athlete';
import { CoachDashboard } from '@/components/dashboards/coach';
import { NutritionistDashboard } from '@/components/dashboards/nutritionist';
import { useUser } from '@/lib/auth';

export default function DashboardPage() {
  const user = useUser();
  switch (user.role) {
    case 'Admin':
      return <AdminDashboard firstName={user.firstName} />;
    case 'Coach':
      return <CoachDashboard firstName={user.firstName} />;
    case 'Nutritionist':
      return <NutritionistDashboard firstName={user.firstName} />;
    default:
      return <AthleteDashboard />;
  }
}
