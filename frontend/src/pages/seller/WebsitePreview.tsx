import { Link } from 'react-router-dom'
import { WebsiteView } from '../../components/WebsiteView'
import { ErrorNote, PageLoader } from '../../components/ui'
import type { PublicWebsite } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function SellerWebsitePreview() {
  const { data, loading, error } = useApi<PublicWebsite>('/seller/website/preview')

  if (loading) return <PageLoader />
  if (error || !data) return <ErrorNote message={error ?? 'Create your website first'} />
  return (
    <div>
      <div className="row-between mb-2">
        <div>
          <h1 style={{ marginBottom: 0 }}>Website preview</h1>
          <p className="muted small">This is what buyers see once the website is published.</p>
        </div>
        <Link className="btn btn-ghost" to="/seller/website">Back to website studio</Link>
      </div>
      <WebsiteView data={data} preview />
    </div>
  )
}
