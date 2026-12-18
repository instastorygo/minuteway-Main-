import { Link } from 'react-router-dom'
import { CustomerProfileSettings } from '../../components/CustomerProfileSettings'

export default function AccountProfile() {
  return (
    <div className="container section">
      <div className="row-between mb-2">
        <div>
          <div className="eyebrow">Customer account</div>
          <h1 style={{ margin: 0 }}>Profile settings</h1>
        </div>
        <div className="row">
          <Link className="btn btn-ghost btn-sm" to="/account/orders">My orders</Link>
          <Link className="btn btn-ghost btn-sm" to="/account/enquiries">My enquiries</Link>
          <Link className="btn btn-ghost btn-sm" to="/account/saved">Saved items</Link>
        </div>
      </div>
      <CustomerProfileSettings />
    </div>
  )
}
