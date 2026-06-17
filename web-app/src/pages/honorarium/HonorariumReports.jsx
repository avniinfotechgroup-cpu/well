import { Card } from '../../components/ui/Card'
import { FileText } from 'lucide-react'

export default function HonorariumReports() {
  return (
    <div className="space-y-6">
      <div className="min-w-0 flex-1">
        <h2 className="text-2xl font-bold leading-7 text-gray-900 sm:truncate sm:text-3xl sm:tracking-tight">
          Honorarium Reports
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Generate honorarium and payment reports
        </p>
      </div>

      <Card className="p-6">
        <div className="text-center py-12">
          <FileText className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">Honorarium Reports</h3>
          <p className="mt-1 text-sm text-gray-500">
            This page will allow generation of honorarium and payment reports.
          </p>
        </div>
      </Card>
    </div>
  )
}