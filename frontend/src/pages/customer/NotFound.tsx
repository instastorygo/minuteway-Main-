import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="container section">
      <div className="empty">
        <strong>Page not found</strong>
        The page you are looking for does not exist.
        <div className="mt-2">
          <Link className="btn btn-primary" to="/">Back to MinuteWay</Link>
        </div>
      </div>
    </div>
  )
}
