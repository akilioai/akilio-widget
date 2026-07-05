import { SparklesIcon } from './Icons'

export function Launcher({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button id="ejibu-launcher" type="button" className="ejibu-launcher" onClick={onClick}>
      <span>
        <SparklesIcon />
      </span>
      <strong>{label}</strong>
    </button>
  )
}
