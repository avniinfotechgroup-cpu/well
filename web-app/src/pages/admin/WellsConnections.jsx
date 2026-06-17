import AdminDashboard from '../dashboard/AdminDashboard'

export default function WellsConnections() {
  return (
    <AdminDashboard
      defaultTab="collections"
      collectionsOnly
      showTabSwitcher={false}
      pageTitle="Wells Connections"
      pageSubtitle="State-wise well map and geotagged collection overview"
      hidePageHeader
    />
  )
}
