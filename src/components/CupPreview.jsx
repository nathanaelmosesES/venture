import { tasteNote, totalMl } from '../utils/coffee.js'
import { CUP_MAX_ML } from '../data/menu.js'

// Visual cup: tinggi tiap layer = ml / 200 ml (kapasitas gelas), jadi gelas
// terlihat penuh persis saat total mencapai batas. Gula larut, tidak jadi layer.
export default function CupPreview({ levels, name }) {
  const pct = (ml) => (ml / CUP_MAX_ML) * 100
  const hasLiquid = totalMl(levels) > 0

  return (
    <div className="cup-wrap">
      <div className="cup">
        {hasLiquid && (
          <div className="steam" aria-hidden="true">
            <span></span>
            <span></span>
            <span></span>
          </div>
        )}
        <div className="cup-glass">
          <div className="cup-liquid">
            {levels.susu > 0 && (
              <div className="layer layer-susu" style={{ height: `${pct(levels.susu)}%` }} />
            )}
            {levels.air > 0 && (
              <div className="layer layer-air" style={{ height: `${pct(levels.air)}%` }} />
            )}
            {levels.espresso > 0 && (
              <div className="layer layer-kopi" style={{ height: `${pct(levels.espresso)}%` }} />
            )}
          </div>
        </div>
        <div className="cup-base" />
      </div>
      <p className="cup-name">{name}</p>
      <p className="cup-note">{tasteNote(levels)}</p>
    </div>
  )
}
