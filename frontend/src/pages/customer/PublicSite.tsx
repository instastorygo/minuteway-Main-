import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { WebsiteView } from '../../components/WebsiteView'
import { ErrorNote, PageLoader } from '../../components/ui'
import type { PublicWebsite } from '../../lib/types'
import { useApi } from '../../lib/useApi'

export default function PublicSite() {
  const { slug } = useParams()
  const { data, loading, error } = useApi<PublicWebsite>(slug ? `/public/sites/${slug}` : null)

  useEffect(() => {
    if (!data) return
    document.title = data.website.seo?.title || `${data.website.name} · MinuteWay`
    const description = data.website.seo?.description || data.website.description
    if (description) {
      let meta = document.querySelector('meta[name="description"]')
      if (!meta) {
        meta = document.createElement('meta')
        meta.setAttribute('name', 'description')
        document.head.appendChild(meta)
      }
      meta.setAttribute('content', description)
    }
  }, [data])

  if (loading) return <div className="container section"><PageLoader /></div>
  if (error || !data) return <div className="container section"><ErrorNote message={error ?? 'Website not found'} /></div>
  return <WebsiteView data={data} />
}
