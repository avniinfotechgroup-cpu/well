import AdminDashboard from '../dashboard/AdminDashboard'

export default function StateWiseDistribution() {
  return (
    <AdminDashboard
      defaultTab="state-distribution"
      showTabSwitcher={false}
      pageTitle="State Wise Distribution"
      pageSubtitle="State-level submission and approval distribution across India"
      hidePageHeader
    />
  )
}
