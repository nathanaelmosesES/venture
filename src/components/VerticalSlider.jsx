import Icon from './Icon.jsx'

// Slider vertikal (bar isi dari bawah) dengan 10 langkah snap. Range input
// transparan dirotasi menutup bar supaya bisa digeser dengan sentuhan di tablet.
// Posisi thumb/fill dihitung di sepanjang jalur geser input (dikurangi 26px di
// tiap ujung = setengah lebar thumb), supaya visual persis di bawah jari.
export default function VerticalSlider({ ingredient, value, onChange }) {
  const { key, label, icon, fill, hint, max, step } = ingredient
  const steps = max / step
  const frac = value / max

  return (
    <div className="vsl">
      <div className="vsl-val">
        {value}
        <span className="vsl-pct">ml</span>
      </div>

      <div className="vsl-bar" style={{ '--f': frac }}>
        <div
          className="vsl-fill"
          style={{ background: fill, height: value === 0 ? 0 : undefined }}
        />
        <div className="vsl-thumb" />
        <input
          className="vsl-input"
          type="range"
          min="0"
          max={steps}
          step="1"
          value={Math.round(value / step)}
          onChange={(e) => onChange(key, Number(e.target.value) * step)}
          aria-label={label}
          aria-valuetext={`${value} ml`}
        />
      </div>

      <div className="vsl-foot">
        <span className="vsl-icon" style={{ color: fill }}>
          <Icon name={icon} size={22} />
        </span>
        <span className="vsl-name">{label}</span>
        <span className="vsl-ml">maks {max} ml</span>
        <span className="vsl-hint">{hint}</span>
      </div>
    </div>
  )
}
