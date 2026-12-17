import type { HealthQuestionnaire } from '../types/models';

interface HealthFormSectionProps {
  value: HealthQuestionnaire;
  onChange: (next: HealthQuestionnaire) => void;
}

interface YesNoRowProps {
  question: string;
  helper?: string;
  checked: boolean;
  onToggle: (val: boolean) => void;
  detailValue?: string;
  detailPlaceholder?: string;
  onDetailChange?: (text: string) => void;
  invertHighlight?: boolean;
}

function YesNoRow({
  question,
  helper,
  checked,
  onToggle,
  detailValue,
  detailPlaceholder,
  onDetailChange,
  invertHighlight = false,
}: YesNoRowProps) {
  const alertActive = invertHighlight ? !checked : checked;

  return (
    <div
      className={`space-y-2 rounded-2xl border p-3 transition ${
        alertActive
          ? 'border-amber-500/40 bg-amber-500/10'
          : 'border-zinc-800 bg-zinc-950/60'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-zinc-100">{question}</p>
          {helper && <p className="text-[11px] text-zinc-400">{helper}</p>}
        </div>
        <div className="flex shrink-0 rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
          <button
            type="button"
            onClick={() => onToggle(false)}
            className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
              !checked
                ? 'bg-zinc-700 text-zinc-100'
                : 'text-zinc-500'
            }`}
          >
            No
          </button>
          <button
            type="button"
            onClick={() => onToggle(true)}
            className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
              checked
                ? 'bg-amber-500 text-zinc-950'
                : 'text-zinc-500'
            }`}
          >
            Sí
          </button>
        </div>
      </div>

      {checked && onDetailChange && (
        <input
          type="text"
          value={detailValue ?? ''}
          onChange={(e) => onDetailChange(e.target.value)}
          placeholder={detailPlaceholder || 'Indica cuáles...'}
          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
        />
      )}
    </div>
  );
}

export function HealthFormSection({ value, onChange }: HealthFormSectionProps) {
  return (
    <div className="space-y-2.5">
      <YesNoRow
        question="¿Tienes alguna alergia conocida?"
        helper="Látex, níquel/metales, pigmentos, jabones, lidocaína, esparadrapo..."
        checked={value.allergies}
        onToggle={(allergies) => onChange({ ...value, allergies })}
        detailValue={value.allergiesDetail}
        detailPlaceholder="Especifica a qué tienes alergia..."
        onDetailChange={(allergiesDetail) =>
          onChange({ ...value, allergiesDetail })
        }
      />

      <YesNoRow
        question="¿Tomas medicación actual o anticoagulantes?"
        helper="Sintrom, aspirina, antibióticos, isotretinoína (Roacután/Dercutane)..."
        checked={value.medicationsOrAnticoagulants}
        onToggle={(medicationsOrAnticoagulants) =>
          onChange({ ...value, medicationsOrAnticoagulants })
        }
        detailValue={value.medicationsDetail}
        detailPlaceholder="Indica qué medicación tomas..."
        onDetailChange={(medicationsDetail) =>
          onChange({ ...value, medicationsDetail })
        }
      />

      <YesNoRow
        question="¿Afecciones en la piel o problemas de cicatrización?"
        helper="Queloides, psoriasis, dermatitis, eczema..."
        checked={value.skinConditions}
        onToggle={(skinConditions) => onChange({ ...value, skinConditions })}
        detailValue={value.skinConditionsDetail}
        detailPlaceholder="Detalla la afección cutánea..."
        onDetailChange={(skinConditionsDetail) =>
          onChange({ ...value, skinConditionsDetail })
        }
      />

      <YesNoRow
        question="¿Alguna enfermedad médica relevante?"
        helper="Epilepsia, diabetes, cardiopatías, hemofilia, hepatitis, VIH..."
        checked={value.chronicOrInfectiousConditions}
        onToggle={(chronicOrInfectiousConditions) =>
          onChange({ ...value, chronicOrInfectiousConditions })
        }
        detailValue={value.conditionsDetail}
        detailPlaceholder="Indica cuál para tomar precauciones..."
        onDetailChange={(conditionsDetail) =>
          onChange({ ...value, conditionsDetail })
        }
      />

      <YesNoRow
        question="¿Estás embarazada o en periodo de lactancia?"
        checked={value.pregnantOrNursing}
        onToggle={(pregnantOrNursing) =>
          onChange({ ...value, pregnantOrNursing })
        }
      />

      <YesNoRow
        question="¿Has consumido alcohol o drogas en las últimas 24 h?"
        checked={value.alcoholOrDrugsLast24h}
        onToggle={(alcoholOrDrugsLast24h) =>
          onChange({ ...value, alcoholOrDrugsLast24h })
        }
      />

      <YesNoRow
        question="¿Has comido en las últimas 3 - 4 horas?"
        helper="Recomendado para evitar bajadas de tensión o mareos"
        checked={value.hasEatenRecently}
        onToggle={(hasEatenRecently) =>
          onChange({ ...value, hasEatenRecently })
        }
        invertHighlight
      />

      <div>
        <label className="mb-1 block text-xs font-medium text-zinc-400">
          Observaciones médicas adicionales (opcional)
        </label>
        <input
          type="text"
          value={value.additionalNotes}
          onChange={(e) =>
            onChange({ ...value, additionalNotes: e.target.value })
          }
          placeholder="Ej. Suelo marearme con las agujas..."
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-zinc-100 focus:border-amber-500 focus:outline-none"
        />
      </div>
    </div>
  );
}
