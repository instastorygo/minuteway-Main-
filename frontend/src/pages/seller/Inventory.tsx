import { useEffect, useState } from 'react'
import { ErrorNote, PageLoader } from '../../components/ui'
import { api, queryString } from '../../lib/api'
import { formatDate, titleCase } from '../../lib/format'
import type { InventoryMovement, InventoryRow, Page } from '../../lib/types'
import { useApi } from '../../lib/useApi'

interface RowState {
  track_inventory: boolean
  stock_quantity: number
}

export default function SellerInventory() {
  const [q, setQ] = useState('')
  const [lowStock, setLowStock] = useState(false)
  const path = `/seller/inventory${queryString({ q, low_stock: lowStock, page_size: 100 })}`
  const { data, loading, error, reload } = useApi<Page<InventoryRow>>(path, [q, lowStock])
  const [rows, setRows] = useState<Record<string, RowState>>({})
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [historyId, setHistoryId] = useState('')
  const { data: movements } = useApi<InventoryMovement[]>(historyId ? `/seller/inventory/${historyId}/movements` : null)

  useEffect(() => {
    const next: Record<string, RowState> = {}
    for (const row of data?.items ?? []) {
      next[row.product_id] = { track_inventory: row.track_inventory, stock_quantity: row.stock_quantity }
    }
    setRows(next)
  }, [data])

  async function save(row: InventoryRow) {
    const state = rows[row.product_id]
    if (!state) return
    setBusyId(row.product_id)
    setActionError('')
    setMessage('')
    try {
      await api.patch(`/seller/inventory/${row.product_id}`, state)
      await reload()
      setMessage(`${row.name} stock updated.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update stock')
    } finally {
      setBusyId('')
    }
  }

  async function adjust(row: InventoryRow, delta: number) {
    setBusyId(row.product_id)
    setActionError('')
    setMessage('')
    try {
      await api.post(`/seller/inventory/${row.product_id}/adjust`, {
        delta,
        reason: delta > 0 ? 'restock' : 'correction',
        note: 'Quick adjustment from inventory page',
      })
      await reload()
      setMessage(`${row.name}: stock adjusted by ${delta}.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not adjust stock')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div>
      <div className="row-between mb-2">
        <div>
          <h1 style={{ marginBottom: 4 }}>Inventory</h1>
          <p className="muted">Track stock for products sold on your website. Untracked products stay always available.</p>
        </div>
      </div>

      <div className="card mb-2">
        <div className="row" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
          <input className="grow" placeholder="Search product or SKU" value={q} onChange={(event) => setQ(event.target.value)} />
          <label className="row small" style={{ gap: '0.4rem' }}>
            <input type="checkbox" checked={lowStock} onChange={(event) => setLowStock(event.target.checked)} />
            Low stock only
          </label>
        </div>
      </div>

      <ErrorNote message={error ?? actionError} />
      {message ? <div className="alert alert-success mb-2">{message}</div> : null}

      <div className="card">
        {loading ? <PageLoader /> : null}
        {!loading && !data?.items.length ? (
          <div className="empty-state">
            <h3>No products found</h3>
            <p>Add products first. Then turn on stock tracking for the ones you sell on your website.</p>
          </div>
        ) : null}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Product</th><th>Track stock</th><th>Quantity</th><th>Stock status</th><th>Updated</th><th>Actions</th></tr></thead>
            <tbody>
              {(data?.items ?? []).map((row) => {
                const state = rows[row.product_id] ?? { track_inventory: row.track_inventory, stock_quantity: row.stock_quantity }
                return (
                  <tr key={row.product_id}>
                    <td><strong>{row.name}</strong><div className="small muted">SKU {row.sku || '—'} · {row.unit}</div></td>
                    <td>
                      <input
                        type="checkbox"
                        checked={state.track_inventory}
                        onChange={(event) => setRows({ ...rows, [row.product_id]: { ...state, track_inventory: event.target.checked } })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        style={{ width: 95 }}
                        value={state.stock_quantity}
                        disabled={!state.track_inventory}
                        onChange={(event) => setRows({ ...rows, [row.product_id]: { ...state, stock_quantity: Number(event.target.value) } })}
                      />
                      {row.low_stock ? <div className="small" style={{ color: '#b45309' }}>Low stock</div> : null}
                    </td>
                    <td>{titleCase(row.stock_status)}</td>
                    <td className="small">{formatDate(row.updated_at)}</td>
                    <td>
                      <div className="row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                        <button className="btn btn-primary btn-sm" disabled={busyId === row.product_id} onClick={() => void save(row)}>Save</button>
                        <button className="btn btn-ghost btn-sm" disabled={busyId === row.product_id} onClick={() => void adjust(row, 10)}>+10</button>
                        <button className="btn btn-ghost btn-sm" disabled={busyId === row.product_id} onClick={() => void adjust(row, -1)}>-1</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => setHistoryId(historyId === row.product_id ? '' : row.product_id)}>History</button>
                      </div>
                      {historyId === row.product_id ? (
                        <div className="timeline mt-1">
                          {(movements ?? []).map((movement) => (
                            <div className="timeline-item" key={movement.id}>
                              <div className="small">{movement.delta > 0 ? '+' : ''}{movement.delta} · {titleCase(movement.reason)}</div>
                              <div className="small muted">{movement.note || 'No note'} · {formatDate(movement.created_at)}</div>
                            </div>
                          ))}
                          {!movements?.length ? <div className="small muted">No movements yet.</div> : null}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
