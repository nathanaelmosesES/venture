import { useEffect, useState } from 'react'
import { syncEngine } from '../sync/index.js'

// Status antrean sync untuk indikator di layar.
export default function useSyncState() {
  const [state, setState] = useState(syncEngine.getState())
  useEffect(() => syncEngine.subscribe(setState), [])
  return state
}
